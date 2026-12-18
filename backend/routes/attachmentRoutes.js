const crypto = require("crypto");
const path = require("path");
const express = require("express");
const multer = require("multer");
const rateLimit = require("express-rate-limit");

const pool = require("../config/db");
const dropbox = require("../services/dropbox");
const { requireAuth, canAccessTicket } = require("../middleware/auth");
const { MAX_FILE_BYTES, inspectUpload } = require("../lib/files");

const router = express.Router();

const MAX_PER_TICKET = 10;
const MAX_TOTAL = Number.parseInt(process.env.MAX_TOTAL_ATTACHMENTS, 10) || 200; // protects the Dropbox quota

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
});

const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many uploads. Please try again later." },
});

// The ticket must exist and belong to the user (staff can open every ticket)
async function requireTicketAccess(req, res, next) {
  const { id } = req.params;

  if (!/^\d+$/.test(id)) {
    return res.status(400).json({ success: false, message: "Invalid ticket ID" });
  }

  try {
    const exists = await pool.query("SELECT 1 FROM tickets WHERE ticket_id = $1", [id]);

    if (exists.rows.length === 0 || !(await canAccessTicket(req.user, id))) {
      return res.status(404).json({ success: false, message: "Ticket not found" });
    }

    next();
  } catch (error) {
    console.error("Attachment access check error:", error);

    res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

function requireStorage(req, res, next) {
  if (!dropbox.isConfigured()) {
    return res.status(503).json({
      success: false,
      message: "File uploads are not configured on this server.",
    });
  }

  next();
}

function receiveFile(req, res, next) {
  upload.single("file")(req, res, (error) => {
    if (!error) return next();

    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ success: false, message: "The file is too large (maximum 5 MB)." });
    }

    res.status(400).json({ success: false, message: "The upload could not be read." });
  });
}

// GET /api/tickets/:id/attachments
router.get("/tickets/:id/attachments", requireAuth, requireTicketAccess, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT a.attachment_id, a.original_name, a.content_type, a.size_bytes,
              a.created_at, e.employee_name AS uploaded_by_name
         FROM ticket_attachments a
         LEFT JOIN employees e ON e.employee_id = a.uploaded_by
        WHERE a.ticket_id = $1
        ORDER BY a.attachment_id`,
      [req.params.id],
    );

    res.json({
      success: true,
      data: result.rows,
      storage_enabled: dropbox.isConfigured(),
    });
  } catch (error) {
    console.error("List attachments error:", error);

    res.status(500).json({ success: false, message: "Failed to load attachments." });
  }
});

// POST /api/tickets/:id/attachments   (multipart form, field name "file")
router.post(
  "/tickets/:id/attachments",
  requireAuth,
  requireTicketAccess,
  requireStorage,
  uploadLimiter,
  receiveFile,
  async (req, res) => {
    const file = req.file;

    if (!file || file.size === 0) {
      return res.status(400).json({ success: false, message: "Please choose a file." });
    }

    const inspected = inspectUpload(file.originalname, file.buffer);

    if (!inspected.ok) {
      return res.status(400).json({
        success: false,
        message: "This file type is not allowed. Use png, jpg, gif, pdf, txt or log.",
      });
    }

    const { name: originalName, extension, contentType } = inspected;

    const ticketId = req.params.id;
    let storedPath = null;

    try {
      const counts = await pool.query(
        `SELECT
           (SELECT COUNT(*) FROM ticket_attachments WHERE ticket_id = $1) AS on_ticket,
           (SELECT COUNT(*) FROM ticket_attachments) AS total`,
        [ticketId],
      );

      if (Number(counts.rows[0].on_ticket) >= MAX_PER_TICKET) {
        return res.status(400).json({
          success: false,
          message: `A ticket can have at most ${MAX_PER_TICKET} attachments.`,
        });
      }

      if (Number(counts.rows[0].total) >= MAX_TOTAL) {
        return res.status(507).json({
          success: false,
          message: "The storage limit for this demo has been reached.",
        });
      }

      // The file in Dropbox gets a random name; the real name is kept in the database only
      storedPath = `/tickets/${ticketId}/${crypto.randomUUID()}.${extension}`;
      await dropbox.uploadFile(storedPath, file.buffer);

      const result = await pool.query(
        `INSERT INTO ticket_attachments
           (ticket_id, uploaded_by, original_name, stored_path, content_type, size_bytes)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING attachment_id, original_name, content_type, size_bytes, created_at`,
        [ticketId, req.user.employee_id, originalName, storedPath, contentType, file.size],
      );

      res.status(201).json({ success: true, data: result.rows[0] });
    } catch (error) {
      console.error("Upload attachment error:", error);

      // The file reached Dropbox but could not be recorded: remove it again
      if (storedPath && !(error instanceof dropbox.DropboxError)) {
        dropbox.deleteFile(storedPath).catch(() => {});
      }

      if (error instanceof dropbox.DropboxError) {
        return res.status(502).json({
          success: false,
          message: "File storage is temporarily unavailable. Please try again later.",
        });
      }

      res.status(500).json({ success: false, message: "Failed to save the attachment." });
    }
  },
);

// GET /api/attachments/:attachmentId/download
router.get("/attachments/:attachmentId/download", requireAuth, async (req, res) => {
  const { attachmentId } = req.params;

  if (!/^\d+$/.test(attachmentId)) {
    return res.status(400).json({ success: false, message: "Invalid attachment ID" });
  }

  try {
    const result = await pool.query(
      `SELECT ticket_id, original_name, stored_path, content_type
         FROM ticket_attachments
        WHERE attachment_id = $1`,
      [attachmentId],
    );

    const row = result.rows[0];

    if (!row || !(await canAccessTicket(req.user, row.ticket_id))) {
      return res.status(404).json({ success: false, message: "Attachment not found" });
    }

    if (!dropbox.isConfigured()) {
      return res.status(503).json({
        success: false,
        message: "File uploads are not configured on this server.",
      });
    }

    const buffer = await dropbox.downloadFile(row.stored_path);
    const extension = path.extname(row.original_name).slice(1).toLowerCase() || "bin";

    // Always a download (never shown inside the page), with the original file name
    res.setHeader("Content-Type", row.content_type);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="attachment.${extension.replace(/[^a-z0-9]/g, "")}"; filename*=UTF-8''${encodeURIComponent(row.original_name)}`,
    );
    res.setHeader("Cache-Control", "private, no-store");
    res.send(buffer);
  } catch (error) {
    console.error("Download attachment error:", error);

    if (error instanceof dropbox.DropboxError) {
      return res.status(502).json({
        success: false,
        message: "File storage is temporarily unavailable. Please try again later.",
      });
    }

    res.status(500).json({ success: false, message: "Failed to download the attachment." });
  }
});

module.exports = router;
