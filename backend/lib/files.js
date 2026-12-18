// Rules for uploaded files: allowed types, safe names, and a check of the real content.

const path = require("path");

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file

// The first bytes of a file tell what it really is, whatever its name says.
// So renaming "virus.exe" to "photo.png" does not get past the check.
const startsWith = (buffer, bytes) => bytes.every((byte, index) => buffer[index] === byte);
const isPlainText = (buffer) => !buffer.subarray(0, 1024).includes(0);

const ALLOWED_TYPES = {
  png: {
    contentType: "image/png",
    matches: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  jpg: { contentType: "image/jpeg", matches: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  jpeg: { contentType: "image/jpeg", matches: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  gif: { contentType: "image/gif", matches: (b) => startsWith(b, [0x47, 0x49, 0x46, 0x38]) },
  pdf: { contentType: "application/pdf", matches: (b) => startsWith(b, [0x25, 0x50, 0x44, 0x46]) },
  txt: { contentType: "text/plain", matches: isPlainText },
  log: { contentType: "text/plain", matches: isPlainText },
};

// Browsers send file names as UTF-8 bytes that multer may read as latin1
// (Thai names turn into gibberish). Undo that when the name looks mis-decoded.
function fixFilenameEncoding(name) {
  if (/[^\u0000-\u00ff]/.test(name)) return name; // already real Unicode

  const decoded = Buffer.from(name, "latin1").toString("utf8");

  return decoded.includes("\ufffd") ? name : decoded;
}

// A safe display name: no folders, no control characters, at most 200 characters
function cleanName(name) {
  const base = path.basename(fixFilenameEncoding(String(name || "")).replace(/\\/g, "/"));
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 200);

  return cleaned || "file";
}

// Checks the name and the content of an upload.
// Returns { ok: true, name, extension, contentType } or { ok: false, reason: "empty" | "type" }.
function inspectUpload(originalName, buffer) {
  if (!buffer || buffer.length === 0) return { ok: false, reason: "empty" };

  const name = cleanName(originalName);
  const extension = path.extname(name).slice(1).toLowerCase();
  const type = Object.hasOwn(ALLOWED_TYPES, extension) ? ALLOWED_TYPES[extension] : null;

  if (!type || !type.matches(buffer)) return { ok: false, reason: "type" };

  return { ok: true, name, extension, contentType: type.contentType };
}

module.exports = { MAX_FILE_BYTES, ALLOWED_TYPES, fixFilenameEncoding, cleanName, inspectUpload };
