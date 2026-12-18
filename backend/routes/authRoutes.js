const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");

const pool = require("../config/db");
const {
  JWT_SECRET,
  COOKIE_NAME,
  SESSION_HOURS,
  isProduction,
} = require("../config/auth");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// Compared against when the email does not exist, so the response time
// does not reveal whether an account is real.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

const cookieOptions = {
  httpOnly: true, // JavaScript in the page can never read the session cookie
  sameSite: "lax",
  secure: isProduction, // HTTPS only in production
  path: "/",
};

// Only FAILED sign-ins count. After too many, sign-in is locked until the window ends.
// Both numbers can be changed in .env (handy for testing, e.g. 3 attempts / 1 minute).
const MAX_FAILED_ATTEMPTS = Number.parseInt(process.env.LOGIN_MAX_ATTEMPTS, 10) || 10;
const WINDOW_MINUTES = Number.parseInt(process.env.LOGIN_WINDOW_MINUTES, 10) || 15;

// Seconds until the lock ends (the login page shows this as a countdown)
function secondsUntilReset(req) {
  const resetTime = req.rateLimit?.resetTime;
  if (!resetTime) return null;

  return Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000));
}

const loginLimiter = rateLimit({
  windowMs: WINDOW_MINUTES * 60 * 1000,
  limit: MAX_FAILED_ATTEMPTS,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (req, res) => {
    const retryAfter = secondsUntilReset(req) ?? WINDOW_MINUTES * 60;

    res.set("Retry-After", String(retryAfter));
    res.status(429).json({
      success: false,
      message: "Too many failed sign-in attempts. Please wait before trying again.",
      retry_after_seconds: retryAfter,
    });
  },
});

// Wrong email or password: also tell the page how many attempts are left
function failedLogin(req, res) {
  const body = { success: false, message: "Invalid email or password." };
  const remaining = req.rateLimit?.remaining;

  if (typeof remaining === "number") {
    body.attempts_remaining = remaining;

    if (remaining === 0) {
      body.retry_after_seconds = secondsUntilReset(req);
    }
  }

  return res.status(401).json(body);
}

function publicUser(user) {
  return {
    employee_id: user.employee_id,
    name: user.employee_name,
    email: user.email,
    role: user.role,
    department_id: user.department_id,
    department_name: user.department_name,
  };
}

// POST /api/auth/login
router.post("/login", loginLimiter, async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");

  if (!email || !password) {
    return res.status(400).json({
      success: false,
      message: "Email and password are required.",
    });
  }

  if (email.length > 150 || password.length > 200) {
    return res.status(400).json({
      success: false,
      message: "Invalid email or password.",
    });
  }

  try {
    const result = await pool.query(
      `SELECT e.employee_id, e.employee_name, e.email, e.role,
              e.password_hash, e.department_id, d.department_name
         FROM employees e
         LEFT JOIN departments d ON d.department_id = e.department_id
        WHERE lower(e.email) = $1
          AND e.is_active IS NOT FALSE`,
      [email],
    );

    const user = result.rows[0];
    const passwordOk = await bcrypt.compare(
      password,
      user?.password_hash || DUMMY_HASH,
    );

    if (!user || !user.password_hash || !passwordOk) {
      return failedLogin(req, res);
    }

    await pool.query(
      "UPDATE employees SET last_login_at = CURRENT_TIMESTAMP WHERE employee_id = $1",
      [user.employee_id],
    );

    const token = jwt.sign({ sub: String(user.employee_id) }, JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: `${SESSION_HOURS}h`,
    });

    res.cookie(COOKIE_NAME, token, {
      ...cookieOptions,
      maxAge: SESSION_HOURS * 60 * 60 * 1000,
    });

    res.json({ success: true, data: publicUser(user) });
  } catch (error) {
    console.error("Login Error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to sign in right now.",
    });
  }
});

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  res.clearCookie(COOKIE_NAME, cookieOptions);
  res.json({ success: true });
});

// GET /api/auth/me : who am I? (used when the page loads)
router.get("/me", requireAuth, (req, res) => {
  res.json({ success: true, data: publicUser(req.user) });
});

module.exports = router;
