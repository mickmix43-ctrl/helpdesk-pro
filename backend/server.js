// In tests the settings come only from the environment, never from backend/.env
if (process.env.NODE_ENV !== "test") {
  require("dotenv").config();
}

const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");

const pool = require("./config/db");
const { isProduction } = require("./config/auth");
const authRoutes = require("./routes/authRoutes");
const ticketRoutes = require("./routes/ticketRoutes");
const attachmentRoutes = require("./routes/attachmentRoutes");
const departmentRoutes = require("./routes/departmentRoutes");

const app = express();
const PORT = process.env.PORT || 3000;

// Origins allowed to call the API from a browser (dev: the Vite server).
// In production the web page and the API share one origin, so this list is not needed.
const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// Behind a hosting proxy (Render, etc.) so secure cookies and IP limits work
if (isProduction) {
  app.set("trust proxy", 1);
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

// Reject state-changing requests that come from a different website
app.use((req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const origin = req.get("origin");
  if (!origin) return next(); // not a browser (curl, Postman, server-to-server)

  const sameOrigin = origin === `${req.protocol}://${req.get("host")}`;
  if (sameOrigin || allowedOrigins.includes(origin)) return next();

  res.status(403).json({ success: false, message: "Origin not allowed." });
});

app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1000,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  }),
);

// Lightweight check for the hosting platform (does not wake the database)
app.get("/healthz", (req, res) => {
  res.type("text").send("ok");
});

// Database Health Check
app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      success: true,
      database: "Connected",
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      database: "Disconnected",
    });
  }
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/tickets", ticketRoutes);
app.use("/api", attachmentRoutes); // /api/tickets/:id/attachments and /api/attachments/:id/download

// Unknown /api paths answer with JSON
app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found.",
  });
});

// Web page (frontend build): used when frontend/dist exists (after npm run build)
const distPath = path.join(__dirname, "../frontend/dist");
const indexPath = path.join(distPath, "index.html");

app.use(express.static(distPath));

app.use((req, res, next) => {
  if (req.method === "GET" && fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  next();
});

// Error handler (must be last): bad JSON and anything unexpected
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON format.",
    });
  }

  console.error(err);

  res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
});

app.listen(PORT, () => {
  console.log(`HelpDesk Pro API running at http://localhost:${PORT}`);
});
