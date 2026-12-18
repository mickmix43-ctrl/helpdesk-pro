// Puts the demo back to its starting state: deletes ALL tickets, people and attachments,
// then loads database/seed.sql and database/demo-accounts.sql again.
//   ALLOW_DEMO_RESET=yes node scripts/reset-demo.js
// Never run this against a database that holds real data.

// In tests the settings come only from the environment, never from backend/.env
if (process.env.NODE_ENV !== "test") {
  require("dotenv").config();
}

const fs = require("fs");
const path = require("path");
const pool = require("../config/db");
const dropbox = require("../services/dropbox");

const projectRoot = path.join(__dirname, "..", "..");

// The seed files have their own BEGIN/COMMIT; here everything runs in one transaction instead
function readSql(file) {
  return fs
    .readFileSync(path.join(projectRoot, file), "utf8")
    .replace(/^\s*(BEGIN|COMMIT);\s*$/gim, "");
}

async function main() {
  if (process.env.ALLOW_DEMO_RESET !== "yes") {
    console.error(
      "Refusing to run: this deletes ALL tickets, people and attachments.\n" +
        "If this is a demo database, run it again with ALLOW_DEMO_RESET=yes",
    );
    process.exit(1);
  }

  const target = await pool.query("SELECT current_database() AS db, current_user AS usr");
  console.log(`Resetting database "${target.rows[0].db}" as "${target.rows[0].usr}" ...`);

  if (dropbox.isConfigured()) {
    await dropbox.deleteFile("/tickets"); // every attachment lives under /tickets
    console.log("Removed the attachments folder from Dropbox.");
  } else {
    console.log("Dropbox is not configured: no files to remove.");
  }

  const sql = [
    "BEGIN;",
    "TRUNCATE TABLE public.ticket_attachments, public.ticket_updates, public.tickets, public.employees, public.departments;",
    readSql("database/seed.sql"),
    readSql("database/demo-accounts.sql"),
    "COMMIT;",
  ].join("\n");

  const client = await pool.connect();

  try {
    await client.query(sql);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  const counts = await pool.query(
    "SELECT (SELECT COUNT(*) FROM tickets) AS tickets, (SELECT COUNT(*) FROM employees) AS employees",
  );
  console.log(`Done: ${counts.rows[0].tickets} tickets, ${counts.rows[0].employees} people.`);
}

main()
  .catch((error) => {
    console.error("Reset failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
