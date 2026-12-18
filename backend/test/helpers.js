// Helpers for the API tests: start the real server, talk to it with a cookie-aware client.

const { spawn, spawnSync } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

const backendDir = path.join(__dirname, "..");

// These tests create and change tickets. Never run them against a database with real or dev data.
function assertSafeDatabase() {
  const target = process.env.DB_NAME || process.env.DATABASE_URL || "";

  if (!/test/i.test(target)) {
    throw new Error(
      "Refusing to run the API tests: they change data. Set DB_NAME to a throw-away database " +
        "whose name contains 'test' (for example helpdesk_test) and load schema.sql, seed.sql, " +
        "the migrations and demo-accounts.sql into it first.",
    );
  }
}

// Puts the throw-away database back to the demo data, so every run starts the same
function resetDatabase() {
  const result = spawnSync(process.execPath, ["scripts/reset-demo.js"], {
    cwd: backendDir,
    env: { ...process.env, NODE_ENV: "test", ALLOW_DEMO_RESET: "yes" },
    encoding: "utf8",
  });

  if (result.status !== 0) {
    throw new Error(`Could not reset the test database:\n${result.stdout}\n${result.stderr}`);
  }
}

// Asks the system for a free port, so an old server that is still running can never be mixed up with this one
function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();

    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForServer(port, child, getOutput) {
  const deadline = Date.now() + 20000;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`The server stopped while starting:\n${getOutput()}`);
    }

    try {
      const response = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (response.ok) return;
    } catch {
      // not ready yet
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error(`The server did not start in time:\n${getOutput()}`);
}

// Starts server.js as a separate process on a free port
async function startServer(extraEnv = {}) {
  const port = await getFreePort();
  let output = "";

  const child = spawn(process.execPath, ["server.js"], {
    cwd: backendDir,
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: String(port),
      JWT_SECRET: "test-secret-test-secret-test-secret-123456",
      CLIENT_ORIGIN: "http://localhost:5173",
      // No Dropbox in tests: the upload routes must answer "not configured"
      DROPBOX_APP_KEY: "",
      DROPBOX_APP_SECRET: "",
      DROPBOX_REFRESH_TOKEN: "",
      ...extraEnv,
    },
  });

  const collect = (chunk) => {
    output = (output + chunk.toString()).slice(-4000);
  };
  child.stdout.on("data", collect);
  child.stderr.on("data", collect);

  await waitForServer(port, child, () => output);

  return {
    port,
    base: `http://127.0.0.1:${port}`,
    output: () => output,
    stop: () =>
      new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once("exit", resolve);
        child.kill();
      }),
  };
}

// A tiny HTTP client that remembers the session cookie, like a browser does
// baseUrl can be a text or a function that returns the text (useful before the server is started)
function makeClient(baseUrl) {
  let cookie = "";
  const base = () => (typeof baseUrl === "function" ? baseUrl() : baseUrl);

  async function request(method, urlPath, { body, form } = {}) {
    const headers = {};
    let payload;

    if (cookie) headers.Cookie = cookie;

    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    } else if (form) {
      payload = form; // the multipart header is added by fetch
    }

    const response = await fetch(base() + urlPath, { method, headers, body: payload });

    const setCookie = response.headers.getSetCookie();
    const session = setCookie
      .map((value) => value.split(";")[0])
      .find((value) => value.startsWith("helpdesk_session="));

    if (session) cookie = session.endsWith("=") ? "" : session; // a cleared cookie means signed out

    let data = null;
    try {
      data = await response.json();
    } catch {
      // not JSON
    }

    return { status: response.status, data, headers: response.headers, setCookie };
  }

  return {
    get: (urlPath) => request("GET", urlPath),
    post: (urlPath, body) => request("POST", urlPath, { body }),
    patch: (urlPath, body) => request("PATCH", urlPath, { body }),
    login: (email, password = "HelpDeskDemo1") =>
      request("POST", "/api/auth/login", { body: { email, password } }),
    upload: (urlPath, filename, content) => {
      const form = new FormData();
      form.append("file", new Blob([content]), filename);
      return request("POST", urlPath, { form });
    },
  };
}

module.exports = { assertSafeDatabase, resetDatabase, startServer, makeClient };
