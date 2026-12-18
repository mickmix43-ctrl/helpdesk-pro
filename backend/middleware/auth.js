const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const { JWT_SECRET, COOKIE_NAME } = require("../config/auth");

// Reads the session cookie and loads the current user from the database,
// so disabled accounts and role changes take effect immediately.
async function loadUser(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return null;
  }

  const result = await pool.query(
    `SELECT e.employee_id, e.employee_name, e.email, e.role,
            e.department_id, d.department_name
       FROM employees e
       LEFT JOIN departments d ON d.department_id = e.department_id
      WHERE e.employee_id = $1
        AND e.is_active IS NOT FALSE`,
    [payload.sub],
  );

  return result.rows[0] || null;
}

async function requireAuth(req, res, next) {
  try {
    const user = await loadUser(req);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Please sign in.",
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error("Auth middleware error:", error);

    res.status(500).json({
      success: false,
      message: "Authentication failed.",
    });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to do this.",
      });
    }

    next();
  };
}

const isStaff = (user) => user.role === "agent" || user.role === "admin";

// Staff can open every ticket; requesters only the tickets they reported
async function canAccessTicket(user, ticketId) {
  if (isStaff(user)) return true;

  const result = await pool.query(
    "SELECT 1 FROM tickets WHERE ticket_id = $1 AND reported_by = $2",
    [ticketId, user.employee_id],
  );

  return result.rows.length > 0;
}

module.exports = { requireAuth, requireRole, isStaff, canAccessTicket };
