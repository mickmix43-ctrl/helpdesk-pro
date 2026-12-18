// Unit tests: pure logic only (no database, no network).   Run: npm run test:unit

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  STATUS_TRANSITIONS,
  VALID_STATUSES,
  isTransitionAllowed,
  canOverrideWorkflow,
} = require("../lib/workflow");
const { parseClientRequestId, isHttpUrl, toText } = require("../lib/validation");
const { MAX_FILE_BYTES, cleanName, fixFilenameEncoding, inspectUpload } = require("../lib/files");

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const GIF = Buffer.from("GIF89a-rest", "latin1");
const PDF = Buffer.from("%PDF-1.7 rest", "latin1");
const EXE = Buffer.from("MZ\x90\x00\x03", "latin1");

describe("status workflow", () => {
  it("allows the normal path", () => {
    assert.ok(isTransitionAllowed("Open", "In Progress"));
    assert.ok(isTransitionAllowed("In Progress", "Resolved"));
    assert.ok(isTransitionAllowed("Resolved", "Closed"));
    assert.ok(isTransitionAllowed("Resolved", "In Progress")); // reopen
  });

  it("does not allow skipping steps", () => {
    assert.ok(!isTransitionAllowed("Open", "Resolved"));
    assert.ok(!isTransitionAllowed("Open", "Closed"));
    assert.ok(!isTransitionAllowed("In Progress", "Open"));
    assert.ok(!isTransitionAllowed("Pending", "Resolved"));
  });

  it("treats Closed and Cancelled as final", () => {
    for (const to of VALID_STATUSES) {
      assert.ok(!isTransitionAllowed("Closed", to), `Closed -> ${to}`);
      assert.ok(!isTransitionAllowed("Cancelled", to), `Cancelled -> ${to}`);
    }
  });

  it("handles unknown statuses without throwing", () => {
    assert.ok(!isTransitionAllowed("Nonsense", "Open"));
    assert.ok(!isTransitionAllowed("constructor", "Open"));
    assert.ok(!isTransitionAllowed(undefined, "Open"));
  });

  it("only ever points to statuses that exist", () => {
    for (const targets of Object.values(STATUS_TRANSITIONS)) {
      for (const status of targets) assert.ok(VALID_STATUSES.includes(status), status);
    }
  });

  it("lets only admins skip the workflow, and only with force: true", () => {
    assert.ok(canOverrideWorkflow(true, { role: "admin" }));
    assert.ok(!canOverrideWorkflow(true, { role: "agent" }));
    assert.ok(!canOverrideWorkflow(true, { role: "requester" }));
    assert.ok(!canOverrideWorkflow(false, { role: "admin" }));
    assert.ok(!canOverrideWorkflow("true", { role: "admin" })); // must be a real boolean
    assert.ok(!canOverrideWorkflow(true, undefined));
  });
});

describe("validation helpers", () => {
  it("accepts a valid client request id and lower-cases it", () => {
    const id = "3F2504E0-4F89-41D3-9A0C-0305E82C3301";
    assert.equal(parseClientRequestId(id), id.toLowerCase());
  });

  it("rejects anything that is not a UUID", () => {
    for (const value of ["", "abc", "1234", null, undefined, 42, {}, "3f2504e0-4f89-41d3-9a0c-0305e82c330"]) {
      assert.equal(parseClientRequestId(value), null, String(value));
    }
  });

  it("accepts only http and https links", () => {
    assert.ok(isHttpUrl("https://example.com/a?b=1"));
    assert.ok(isHttpUrl("http://example.com"));
    assert.ok(!isHttpUrl("javascript:alert(1)"));
    assert.ok(!isHttpUrl("data:text/html,<script>alert(1)</script>"));
    assert.ok(!isHttpUrl("ftp://example.com"));
    assert.ok(!isHttpUrl("not a url"));
    assert.ok(!isHttpUrl(""));
  });

  it("turns any value into trimmed text", () => {
    assert.equal(toText("  hi  "), "hi");
    assert.equal(toText(42), "42");
    assert.equal(toText(null), "");
    assert.equal(toText(undefined), "");
  });
});

describe("uploaded file names", () => {
  it("repairs a Thai name that was read as latin1", () => {
    const garbled = Buffer.from("รูปหน้าจอ.png", "utf8").toString("latin1");
    assert.equal(cleanName(garbled), "รูปหน้าจอ.png");
  });

  it("keeps names that are already correct", () => {
    assert.equal(cleanName("รูปหน้าจอ.png"), "รูปหน้าจอ.png");
    assert.equal(cleanName("café.png"), "café.png");
    assert.equal(cleanName(Buffer.from("café.png", "utf8").toString("latin1")), "café.png");
    assert.equal(fixFilenameEncoding("plain.txt"), "plain.txt");
  });

  it("removes folders and control characters", () => {
    assert.equal(cleanName("../../etc/passwd"), "passwd");
    assert.equal(cleanName("..\\..\\evil.png"), "evil.png");
    assert.equal(cleanName("a\u0000b.png"), "ab.png");
    assert.equal(cleanName(""), "file");
    assert.equal(cleanName(undefined), "file");
  });

  it("shortens very long names", () => {
    assert.ok(cleanName("x".repeat(500) + ".png").length <= 200);
  });
});

describe("upload inspection", () => {
  it("accepts real files of every allowed type", () => {
    assert.deepEqual(inspectUpload("shot.png", PNG), { ok: true, name: "shot.png", extension: "png", contentType: "image/png" });
    assert.equal(inspectUpload("photo.jpg", JPEG).contentType, "image/jpeg");
    assert.equal(inspectUpload("photo.jpeg", JPEG).contentType, "image/jpeg");
    assert.equal(inspectUpload("anim.gif", GIF).contentType, "image/gif");
    assert.equal(inspectUpload("manual.pdf", PDF).contentType, "application/pdf");
    assert.equal(inspectUpload("notes.txt", Buffer.from("hello")).contentType, "text/plain");
    assert.equal(inspectUpload("error.log", Buffer.from("line 1\nline 2")).contentType, "text/plain");
  });

  it("ignores upper/lower case in the extension", () => {
    assert.ok(inspectUpload("SHOT.PNG", PNG).ok);
    assert.ok(inspectUpload("Report.Pdf", PDF).ok);
  });

  it("rejects a program renamed to look like a picture", () => {
    assert.deepEqual(inspectUpload("photo.png", EXE), { ok: false, reason: "type" });
    assert.deepEqual(inspectUpload("photo.jpg", EXE), { ok: false, reason: "type" });
    assert.deepEqual(inspectUpload("manual.pdf", EXE), { ok: false, reason: "type" });
  });

  it("rejects a picture with the wrong extension", () => {
    assert.ok(!inspectUpload("photo.pdf", PNG).ok);
    assert.ok(!inspectUpload("photo.gif", JPEG).ok);
  });

  it("rejects binary data pretending to be text", () => {
    assert.ok(!inspectUpload("notes.txt", Buffer.from([0x4d, 0x5a, 0x00, 0x01])).ok);
  });

  it("rejects types that are not on the list", () => {
    for (const name of ["setup.exe", "page.html", "image.svg", "archive.zip", "script.js", "noextension", "constructor"]) {
      assert.deepEqual(inspectUpload(name, PNG), { ok: false, reason: "type" }, name);
    }
  });

  it("rejects an empty file", () => {
    assert.deepEqual(inspectUpload("empty.png", Buffer.alloc(0)), { ok: false, reason: "empty" });
    assert.deepEqual(inspectUpload("empty.png", undefined), { ok: false, reason: "empty" });
  });

  it("keeps the size limit at 5 MB", () => {
    assert.equal(MAX_FILE_BYTES, 5 * 1024 * 1024);
  });
});
