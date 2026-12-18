const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const crypto = require("crypto");
const { requireAuth, requireRole, isStaff, canAccessTicket } = require("../middleware/auth");
const { VALID_STATUSES, isTransitionAllowed, canOverrideWorkflow } = require("../lib/workflow");
const { isHttpUrl, parseClientRequestId, toText: text } = require("../lib/validation");

// Every ticket route needs a signed-in user
router.use(requireAuth);

const VALID_PRIORITIES = ["Low", "Normal", "High", "Urgent"];
const VALID_UPDATE_TYPES = ["Work Log", "Diagnosis", "Parts", "Resolution"];

// Generate a unique ticket number
function generateTicketNo() {
  const year = new Date().getFullYear();
  const random = crypto.randomBytes(3).toString("hex").toUpperCase();

  return `IT-${year}-${random}`;
}

// POST /api/tickets : create a ticket
router.post("/", async (req, res) => {
  const {
    requester_name,
    requester_email,
    department_id,
    category,
    priority,
    location,
    issue_request,
    client_request_id,
  } = req.body;

  if (
    !requester_name?.trim() ||
    !department_id ||
    !category ||
    !priority ||
    !issue_request?.trim()
  ) {
    return res.status(400).json({
      success: false,
      message: "Please complete all required fields.",
    });
  }

  if (!VALID_PRIORITIES.includes(priority)) {
    return res.status(400).json({
      success: false,
      message: "Invalid priority.",
    });
  }

  if (!/^\d+$/.test(String(department_id))) {
    return res.status(400).json({
      success: false,
      message: "Invalid department.",
    });
  }

  // Offline tickets carry a random id so a retry never creates a second ticket
  const clientRequestId = parseClientRequestId(client_request_id);

  try {
    let result;

    // If the ticket number already exists (unique violation = 23505), draw a new one and retry
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        result = await pool.query(
          `INSERT INTO tickets (
            ticket_no,
            requester_name,
            requester_email,
            department_id,
            category,
            priority,
            location,
            issue_request,
            status,
            reported_by,
            client_request_id
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Open', $9, $10)
          ON CONFLICT (client_request_id) DO NOTHING
          RETURNING ticket_id, ticket_no, date_reported, status`,
          [
            generateTicketNo(),
            requester_name.trim(),
            requester_email?.trim() || null,
            department_id,
            category,
            priority,
            location?.trim() || null,
            issue_request.trim(),
            req.user.employee_id,
            clientRequestId,
          ],
        );
        break;
      } catch (error) {
        if (error.code === "23505" && attempt < 5) continue;
        throw error;
      }
    }

    // Nothing inserted = this client_request_id was already used: return that ticket (if it is the user's own)
    if (result.rows.length === 0) {
      const existing = await pool.query(
        `SELECT ticket_id, ticket_no, date_reported, status, reported_by
           FROM tickets
          WHERE client_request_id = $1`,
        [clientRequestId],
      );

      const row = existing.rows[0];

      if (!row || String(row.reported_by) !== String(req.user.employee_id)) {
        return res.status(409).json({
          success: false,
          message: "This request id is already in use.",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Ticket was already created.",
        data: {
          ticket_id: row.ticket_id,
          ticket_no: row.ticket_no,
          date_reported: row.date_reported,
          status: row.status,
        },
      });
    }

    res.status(201).json({
      success: true,
      message: "Ticket created successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Create Ticket Error:", error);

    // 23503 = foreign key violation (department_id does not exist in departments)
    if (error.code === "23503") {
      return res.status(400).json({
        success: false,
        message: "Department does not exist.",
      });
    }

    res.status(500).json({
      success: false,
      message: "Unable to create ticket.",
    });
  }
});

// GET /api/tickets : list tickets (requesters only see their own)
router.get("/", async (req, res) => {
  try {
    const staff = isStaff(req.user);

    const result = await pool.query(
      `
      SELECT
        t.ticket_id,
        t.ticket_no,
        t.date_reported,
        t.requester_name,
        t.requester_email,
        d.department_name,
        t.category,
        t.priority,
        t.location,
        t.issue_request,
        t.status
      FROM tickets t
      LEFT JOIN departments d
        ON t.department_id = d.department_id
      ${staff ? "" : "WHERE t.reported_by = $1"}
      ORDER BY t.ticket_id DESC
    `,
      staff ? [] : [req.user.employee_id],
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Error fetching tickets:", error);

    res.status(500).json({
      message: "Failed to fetch tickets from database",
    });
  }
});

// GET /api/tickets/:id : ticket details
router.get("/:id", async (req, res) => {
  const { id } = req.params;

  if (!/^\d+$/.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid ticket ID",
    });
  }

  try {
    if (!(await canAccessTicket(req.user, id))) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    const result = await pool.query(
      `
      SELECT
        t.ticket_id,
        t.ticket_no,
        t.date_reported,
        t.requester_name,
        t.requester_email,
        d.department_name,
        t.category,
        t.priority,
        t.location,
        t.issue_request,
        t.status,
        t.assigned_to,
        t.resolution
      FROM tickets t
      LEFT JOIN departments d
        ON t.department_id = d.department_id
      WHERE t.ticket_id = $1
      `,
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Get Ticket Detail Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve ticket detail",
    });
  }
});

// GET /api/tickets/:id/updates : history of IT updates
router.get("/:id/updates", async (req, res) => {
  const { id } = req.params;

  if (!/^\d+$/.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid ticket ID",
    });
  }

  try {
    if (!(await canAccessTicket(req.user, id))) {
      return res.json({ success: true, data: [] });
    }

    const staff = isStaff(req.user);

    const result = await pool.query(
      `
      SELECT
        u.update_id,
        u.ticket_id,
        u.update_at,
        u.updated_by,
        e.employee_name AS updated_by_name,
        u.update_type,
        u.previous_status,
        u.new_status,
        u.update_summary,
        u.diagnosis,
        u.action_taken,
        u.solution_detail,
        u.part_used,
        u.downtime_minutes,
        u.attachment_url,
        u.next_action
        ${staff ? ", u.internal_note" : ""}
      FROM ticket_updates u
      LEFT JOIN employees e ON e.employee_id = u.updated_by
      WHERE u.ticket_id = $1
      ORDER BY u.update_at DESC, u.update_id DESC
      `,
      [id],
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get Repair History Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve repair history",
    });
  }
});

// POST /api/tickets/:id/updates : add an IT update / repair log entry
router.post("/:id/updates", requireRole("agent", "admin"), async (req, res) => {
  const { id } = req.params;

  if (!/^\d+$/.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid ticket ID",
    });
  }

  const {
    update_type,
    new_status,
    update_summary,
    diagnosis,
    action_taken,
    solution_detail,
    part_used,
    downtime_minutes,
    attachment_url,
    next_action,
    internal_note,
  } = req.body;

  // The author is always the signed-in user, never a value from the request body
  const updated_by = req.user.employee_id;

  // Required fields
  if (!text(action_taken)) {
    return res.status(400).json({
      success: false,
      message: "Action Taken is required.",
    });
  }

  // Validate downtime
  const downtime = Number(downtime_minutes ?? 0);

  if (!Number.isInteger(downtime) || downtime < 0) {
    return res.status(400).json({
      success: false,
      message: "Downtime must be a non-negative integer.",
    });
  }

  // Validate update type
  const type = update_type || "Work Log";

  if (!VALID_UPDATE_TYPES.includes(type)) {
    return res.status(400).json({
      success: false,
      message: "Invalid update type.",
    });
  }

  // Validate new status (optional)
  if (new_status && !VALID_STATUSES.includes(new_status)) {
    return res.status(400).json({
      success: false,
      message: "Invalid status.",
    });
  }

  // Validate attachment URL (optional): http or https only
  if (text(attachment_url) && !isHttpUrl(text(attachment_url))) {
    return res.status(400).json({
      success: false,
      message: "Attachment URL must start with http:// or https://",
    });
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    // Lock the ticket row and read the current status (= previous_status)
    const ticketCheck = await client.query(
      "SELECT status FROM tickets WHERE ticket_id = $1 FOR UPDATE",
      [id],
    );

    if (ticketCheck.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
    }

    const previousStatus = ticketCheck.rows[0].status;
    // No new_status in the request means the status stays the same
    const finalStatus = new_status || previousStatus;

    // A status change must follow the workflow
    if (
      finalStatus !== previousStatus &&
      !isTransitionAllowed(previousStatus, finalStatus) &&
      !canOverrideWorkflow(req.body.force, req.user)
    ) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        success: false,
        message: `Cannot change status from ${previousStatus} to ${finalStatus}`,
      });
    }

    // Insert Repair Log
    const result = await client.query(
      `
      INSERT INTO ticket_updates (
        ticket_id,
        updated_by,
        update_type,
        previous_status,
        new_status,
        update_summary,
        diagnosis,
        action_taken,
        solution_detail,
        part_used,
        downtime_minutes,
        attachment_url,
        next_action,
        internal_note
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      RETURNING *
      `,
      [
        id,
        text(updated_by),
        type,
        previousStatus,
        finalStatus,
        text(update_summary) || null,
        text(diagnosis) || null,
        text(action_taken),
        text(solution_detail) || null,
        text(part_used) || null,
        downtime,
        text(attachment_url) || null,
        text(next_action) || null,
        text(internal_note) || null,
      ],
    );

    // Update the ticket's status if it changed
    if (finalStatus !== previousStatus) {
      await client.query("UPDATE tickets SET status = $1 WHERE ticket_id = $2", [
        finalStatus,
        id,
      ]);
    }

    await client.query("COMMIT");

    res.status(201).json({
      success: true,
      message: "IT Update saved successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    await client?.query("ROLLBACK").catch(() => {});
    console.error("Create IT Update Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to save IT Update.",
    });
  } finally {
    client?.release();
  }
});

// PATCH /api/tickets/:id/status : change the status (and record it in the history)
router.patch("/:id/status", requireRole("agent", "admin"), async (req, res) => {
  const { id } = req.params;

  if (!/^\d+$/.test(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid ticket ID",
    });
  }

  const { new_status, update_summary } = req.body;
  const updated_by = req.user.employee_id;

  if (!new_status || !VALID_STATUSES.includes(new_status)) {
    return res.status(400).json({
      success: false,
      message: "Invalid or missing status.",
    });
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const ticketCheck = await client.query(
      "SELECT status FROM tickets WHERE ticket_id = $1 FOR UPDATE",
      [id],
    );

    if (ticketCheck.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
    }

    const previousStatus = ticketCheck.rows[0].status;

    if (previousStatus === new_status) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        success: false,
        message: "Ticket already has this status.",
      });
    }

    if (
      !isTransitionAllowed(previousStatus, new_status) &&
      !canOverrideWorkflow(req.body.force, req.user)
    ) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        success: false,
        message: `Cannot change status from ${previousStatus} to ${new_status}`,
      });
    }

    const summary =
      text(update_summary) || `Status changed to ${new_status}`;

    // Record the status change in the history
    await client.query(
      `
      INSERT INTO ticket_updates (
        ticket_id,
        updated_by,
        update_type,
        previous_status,
        new_status,
        update_summary,
        action_taken
      )
      VALUES ($1,$2,'Status Change',$3,$4,$5,$6)
      `,
      [
        id,
        text(updated_by),
        previousStatus,
        new_status,
        summary,
        `Status changed from ${previousStatus} to ${new_status}`,
      ],
    );

    const result = await client.query(
      `
      UPDATE tickets
      SET status = $1
      WHERE ticket_id = $2
      RETURNING ticket_id, ticket_no, status
      `,
      [new_status, id],
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Ticket status updated successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    await client?.query("ROLLBACK").catch(() => {});
    console.error("Update Ticket Status Error:", error);

    // 23503 = foreign key violation (e.g. updated_by is not in employees)
    if (error.code === "23503") {
      return res.status(400).json({
        success: false,
        message: "Updated By does not match any employee.",
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to update ticket status.",
    });
  } finally {
    client?.release();
  }
});

module.exports = router;