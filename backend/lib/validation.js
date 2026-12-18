// Small input checks shared by the routes.

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Tickets written offline carry a random id so a retry never creates a second ticket.
// Returns the id in lower case, or null when the value is not a valid UUID.
function parseClientRequestId(value) {
  return typeof value === "string" && UUID_PATTERN.test(value) ? value.toLowerCase() : null;
}

// Only http and https links are accepted (blocks javascript: and other schemes)
function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

// Any value as a trimmed string (null and undefined become "")
function toText(value) {
  return value === undefined || value === null ? "" : String(value).trim();
}

module.exports = { parseClientRequestId, isHttpUrl, toText };
