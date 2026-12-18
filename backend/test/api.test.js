// API tests: start the real server against a throw-away PostgreSQL database and call it over HTTP.
// Needs a database loaded with schema.sql, seed.sql, all migrations and demo-accounts.sql.
//   DB_NAME=helpdesk_test DB_USER=... DB_PASSWORD=... npm run test:api

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { randomUUID } = require("node:crypto");
const { assertSafeDatabase, resetDatabase, startServer, makeClient } = require("./helpers");

const ADMIN = "alex.morgan@example.test";
const AGENT = "priya.shah@example.test";
const SARA = "sara.lopez@example.test"; // requester, reported tickets 1, 6 and 12
const TOM = "tom.becker@example.test"; // requester, reported tickets 3 and 8

const SARAS_TICKETS = ["IT-2026-3F9A12", "IT-2026-5F0B72", "IT-2026-92D3B8"];

// A request with a chosen Origin header (fetch does not always allow setting it)
function postWithOrigin(port, urlPath, origin) {
  return new Promise((resolve, reject) => {
    const request = http.request(
      { host: "127.0.0.1", port, path: urlPath, method: "POST", headers: { Origin: origin } },
      (response) => {
        response.resume();
        response.on("end", () => resolve(response.statusCode));
      },
    );
    request.on("error", reject);
    request.end();
  });
}

describe("HelpDesk Pro API", () => {
  let server;
  let BASE;
  let PORT;

  before(async () => {
    assertSafeDatabase();
    resetDatabase();
    server = await startServer();
    BASE = server.base;
    PORT = server.port;
  });

  after(async () => {
    if (server) await server.stop();
  });

  describe("public endpoints", () => {
    it("answers the platform health check without the database", async () => {
      const response = await fetch(`${BASE}/healthz`);
      assert.equal(response.status, 200);
      assert.equal(await response.text(), "ok");
    });

    it("reports that the database works", async () => {
      const result = await makeClient(() => BASE).get("/api/health");
      assert.equal(result.status, 200);
      assert.equal(result.data.database, "Connected");
    });

    it("answers unknown API paths with JSON", async () => {
      const result = await makeClient(() => BASE).get("/api/nope");
      assert.equal(result.status, 404);
      assert.equal(result.data.success, false);
    });

    it("needs a sign-in for everything else", async () => {
      const anonymous = makeClient(() => BASE);

      for (const urlPath of ["/api/tickets", "/api/tickets/1", "/api/tickets/1/updates", "/api/departments"]) {
        const result = await anonymous.get(urlPath);
        assert.equal(result.status, 401, urlPath);
      }
    });
  });

  describe("signing in", () => {
    it("rejects a wrong password and says how many attempts are left", async () => {
      const result = await makeClient(() => BASE).login(SARA, "wrong-password");
      assert.equal(result.status, 401);
      assert.equal(result.data.message, "Invalid email or password.");
      assert.equal(typeof result.data.attempts_remaining, "number");
    });

    it("answers an unknown email exactly like a wrong password", async () => {
      const result = await makeClient(() => BASE).login("nobody@example.test", "whatever-123");
      assert.equal(result.status, 401);
      assert.equal(result.data.message, "Invalid email or password.");
    });

    it("signs in, sets a protected cookie, and signs out again", async () => {
      const client = makeClient(() => BASE);

      const login = await client.login(SARA);
      assert.equal(login.status, 200);
      assert.equal(login.data.data.role, "requester");

      const cookie = login.setCookie.join(";");
      assert.match(cookie, /HttpOnly/i);
      assert.match(cookie, /SameSite=Lax/i);

      const me = await client.get("/api/auth/me");
      assert.equal(me.status, 200);
      assert.equal(me.data.data.email, SARA);

      assert.equal((await client.post("/api/auth/logout")).status, 200);
      assert.equal((await client.get("/api/auth/me")).status, 401);
    });
  });

  describe("a requester", () => {
    const sara = makeClient(() => BASE);

    before(async () => {
      assert.equal((await sara.login(SARA)).status, 200);
    });

    it("sees only the tickets they reported", async () => {
      const result = await sara.get("/api/tickets");
      assert.equal(result.status, 200);
      assert.deepEqual(result.data.map((ticket) => ticket.ticket_no).sort(), SARAS_TICKETS);
    });

    it("cannot open someone else's ticket", async () => {
      assert.equal((await sara.get("/api/tickets/2")).status, 404);
    });

    it("cannot read someone else's history", async () => {
      const result = await sara.get("/api/tickets/2/updates");
      assert.equal(result.status, 200);
      assert.deepEqual(result.data.data, []);
    });

    it("can read the history of their own ticket, without internal notes", async () => {
      const result = await sara.get("/api/tickets/1/updates");
      assert.equal(result.status, 200);
      assert.ok(result.data.data.length >= 4);

      for (const row of result.data.data) {
        assert.ok(!("internal_note" in row), "internal_note must not be sent to requesters");
      }
    });

    it("cannot change a status", async () => {
      const result = await sara.patch("/api/tickets/1/status", { new_status: "In Progress" });
      assert.equal(result.status, 403);
    });

    it("cannot add an IT update", async () => {
      const result = await sara.post("/api/tickets/1/updates", { action_taken: "Trying to sneak in" });
      assert.equal(result.status, 403);
    });
  });

  describe("creating tickets", () => {
    const sara = makeClient(() => BASE);
    const tom = makeClient(() => BASE);
    const requestId = randomUUID();
    const payload = {
      requester_name: "Sara Lopez",
      department_id: 2,
      category: "Hardware",
      priority: "Normal",
      location: "Finance office",
      issue_request: "Keyboard keys are stuck",
      client_request_id: requestId,
    };
    let ticketNo;

    before(async () => {
      await sara.login(SARA);
      await tom.login(TOM);
    });

    it("creates a ticket", async () => {
      const result = await sara.post("/api/tickets", payload);
      assert.equal(result.status, 201);
      assert.match(result.data.data.ticket_no, /^IT-\d{4}-[0-9A-F]{6}$/);
      assert.equal(result.data.data.status, "Open");
      ticketNo = result.data.data.ticket_no;
    });

    it("returns the same ticket when the same request is sent again (no duplicate)", async () => {
      const again = await sara.post("/api/tickets", payload);
      assert.equal(again.status, 200);
      assert.equal(again.data.data.ticket_no, ticketNo);

      const list = await sara.get("/api/tickets");
      assert.equal(list.data.filter((ticket) => ticket.ticket_no === ticketNo).length, 1);
      assert.equal(list.data.length, SARAS_TICKETS.length + 1);
    });

    it("does not let another person claim the same request id", async () => {
      const result = await tom.post("/api/tickets", { ...payload, requester_name: "Tom Becker" });
      assert.equal(result.status, 409);
    });

    it("rejects a ticket with missing fields", async () => {
      const result = await sara.post("/api/tickets", {});
      assert.equal(result.status, 400);
      assert.equal(result.data.message, "Please complete all required fields.");
    });

    it("rejects an unknown department", async () => {
      const result = await sara.post("/api/tickets", { ...payload, client_request_id: randomUUID(), department_id: 99999 });
      assert.equal(result.status, 400);
      assert.equal(result.data.message, "Department does not exist.");
    });

    it("rejects an invalid priority", async () => {
      const result = await sara.post("/api/tickets", { ...payload, client_request_id: randomUUID(), priority: "Critical" });
      assert.equal(result.status, 400);
      assert.equal(result.data.message, "Invalid priority.");
    });
  });

  describe("IT staff", () => {
    const agent = makeClient(() => BASE);
    const admin = makeClient(() => BASE);

    before(async () => {
      assert.equal((await agent.login(AGENT)).status, 200);
      assert.equal((await admin.login(ADMIN)).status, 200);
    });

    it("sees every ticket", async () => {
      const result = await agent.get("/api/tickets");
      assert.equal(result.status, 200);
      assert.ok(result.data.length >= 12);
    });

    it("can read internal notes", async () => {
      const result = await agent.get("/api/tickets/2/updates");
      assert.ok(result.data.data.some((row) => typeof row.internal_note === "string" && row.internal_note.length > 0));
    });

    it("moves a ticket forward and the history says who did it", async () => {
      const change = await agent.patch("/api/tickets/7/status", {
        new_status: "In Progress",
        update_summary: "Looking at it",
      });
      assert.equal(change.status, 200);
      assert.equal(change.data.data.status, "In Progress");

      const history = await agent.get("/api/tickets/7/updates");
      const latest = history.data.data[0];
      assert.equal(latest.update_type, "Status Change");
      assert.equal(latest.previous_status, "Open");
      assert.equal(latest.new_status, "In Progress");
      assert.equal(latest.updated_by_name, "Priya Shah");
    });

    it("refuses to repeat the same status", async () => {
      const result = await agent.patch("/api/tickets/7/status", { new_status: "In Progress" });
      assert.equal(result.status, 400);
      assert.match(result.data.message, /already/);
    });

    it("refuses to skip the workflow", async () => {
      const result = await agent.patch("/api/tickets/7/status", { new_status: "Closed" });
      assert.equal(result.status, 400);
      assert.match(result.data.message, /Cannot change status/);
    });

    it("ignores 'force' from someone who is not an admin", async () => {
      const result = await agent.patch("/api/tickets/7/status", { new_status: "Closed", force: true });
      assert.equal(result.status, 400);
    });

    it("lets an admin override the workflow", async () => {
      const result = await admin.patch("/api/tickets/7/status", { new_status: "Closed", force: true });
      assert.equal(result.status, 200);
      assert.equal(result.data.data.status, "Closed");
    });

    it("rejects a status that does not exist", async () => {
      const result = await agent.patch("/api/tickets/3/status", { new_status: "Banana" });
      assert.equal(result.status, 400);
    });
  });

  describe("attachments without Dropbox", () => {
    const sara = makeClient(() => BASE);

    before(async () => {
      await sara.login(SARA);
    });

    it("lists nothing and says that storage is off", async () => {
      const result = await sara.get("/api/tickets/1/attachments");
      assert.equal(result.status, 200);
      assert.deepEqual(result.data.data, []);
      assert.equal(result.data.storage_enabled, false);
    });

    it("hides the attachments of other people's tickets", async () => {
      assert.equal((await sara.get("/api/tickets/2/attachments")).status, 404);
    });

    it("refuses uploads when storage is not configured", async () => {
      const result = await sara.upload("/api/tickets/1/attachments", "shot.png", Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      assert.equal(result.status, 503);
      assert.match(result.data.message, /not configured/);
    });

    it("answers 404 for an attachment that does not exist", async () => {
      assert.equal((await sara.get("/api/attachments/999999/download")).status, 404);
    });
  });

  describe("requests from another website", () => {
    it("rejects a state-changing request from an unknown origin", async () => {
      assert.equal(await postWithOrigin(PORT, "/api/auth/logout", "https://evil.example"), 403);
    });

    it("accepts the site's own origin and the dev server origin", async () => {
      assert.equal(await postWithOrigin(PORT, "/api/auth/logout", `http://127.0.0.1:${PORT}`), 200);
      assert.equal(await postWithOrigin(PORT, "/api/auth/logout", "http://localhost:5173"), 200);
    });
  });
});

describe("sign-in lock", () => {
  let server;

  before(async () => {
    assertSafeDatabase();
    server = await startServer({ LOGIN_MAX_ATTEMPTS: "3", LOGIN_WINDOW_MINUTES: "1" });
  });

  after(async () => {
    if (server) await server.stop();
  });

  it("locks after too many failed attempts and says how long to wait", async () => {
    const client = makeClient(server.base);
    const info = (result) => `${result.status} ${JSON.stringify(result.data)}\n--- server output ---\n${server.output()}`;

    const first = await client.login(TOM, "bad-password-1");
    assert.equal(first.status, 401, info(first));
    assert.equal(first.data.attempts_remaining, 2);

    const second = await client.login(TOM, "bad-password-2");
    assert.equal(second.status, 401, info(second));
    assert.equal(second.data.attempts_remaining, 1);

    const third = await client.login(TOM, "bad-password-3");
    assert.equal(third.status, 401, info(third));
    assert.equal(third.data.attempts_remaining, 0);
    assert.ok(third.data.retry_after_seconds > 0);

    const locked = await client.login(TOM, "bad-password-4");
    assert.equal(locked.status, 429, info(locked));
    assert.ok(locked.data.retry_after_seconds >= 1 && locked.data.retry_after_seconds <= 60);
    assert.ok(locked.headers.get("retry-after"));

    // Even the right password is refused while the lock lasts
    assert.equal((await client.login(TOM)).status, 429);
  });
});
