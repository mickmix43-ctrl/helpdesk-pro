const { Pool } = require("pg");

// Cloud (Render + Neon): one connection string in DATABASE_URL.
// Local development: the separate DB_* values from backend/.env.
const config = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT) || 5432,
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    };

const pool = new Pool({
  ...config,
  max: 5, // small pool: free database plans allow few connections
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000, // a sleeping cloud database needs a moment to wake up
});

// A dropped idle connection (for example when the database restarts) must not crash the app
pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error.message);
});

module.exports = pool;
