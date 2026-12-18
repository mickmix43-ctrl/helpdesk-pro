// Talks to the Dropbox API. Files are stored inside this app's own folder
// (Dropbox: Apps/<your app name>/), never anywhere else in the account.

const APP_KEY = process.env.DROPBOX_APP_KEY;
const APP_SECRET = process.env.DROPBOX_APP_SECRET;
const REFRESH_TOKEN = process.env.DROPBOX_REFRESH_TOKEN;

class DropboxError extends Error {
  constructor(message, status, detail) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

function isConfigured() {
  return Boolean(APP_KEY && APP_SECRET && REFRESH_TOKEN);
}

// Access tokens last about 4 hours; the refresh token never expires (unless revoked)
let cachedToken = null;
let cachedUntil = 0;

async function getAccessToken() {
  if (cachedToken && Date.now() < cachedUntil - 60 * 1000) {
    return cachedToken;
  }

  const basic = Buffer.from(`${APP_KEY}:${APP_SECRET}`).toString("base64");

  const response = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: REFRESH_TOKEN,
    }),
  });

  if (!response.ok) {
    throw new DropboxError("Could not get a Dropbox access token", response.status);
  }

  const data = await response.json();
  cachedToken = data.access_token;
  cachedUntil = Date.now() + data.expires_in * 1000;

  return cachedToken;
}

// The Dropbox-API-Arg header must be plain ASCII JSON
function headerSafeJson(value) {
  return JSON.stringify(value).replace(
    /[\u007f-\uffff]/g,
    (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"),
  );
}

// Calls a "content" endpoint (upload / download), retrying once if the token was rejected
async function contentRequest(endpoint, arg, body) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getAccessToken();

    const headers = {
      Authorization: `Bearer ${token}`,
      "Dropbox-API-Arg": headerSafeJson(arg),
    };
    if (body) headers["Content-Type"] = "application/octet-stream";

    const response = await fetch(`https://content.dropboxapi.com/2/${endpoint}`, {
      method: "POST",
      headers,
      body,
    });

    if (response.status === 401 && attempt === 0) {
      cachedToken = null;
      continue;
    }

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new DropboxError(`Dropbox ${endpoint} failed`, response.status, detail);
    }

    return response;
  }

  throw new DropboxError(`Dropbox ${endpoint} failed`, 401);
}

async function uploadFile(path, buffer) {
  const response = await contentRequest(
    "files/upload",
    { path, mode: "add", autorename: true, mute: true },
    buffer,
  );

  return response.json();
}

async function downloadFile(path) {
  const response = await contentRequest("files/download", { path });

  return Buffer.from(await response.arrayBuffer());
}

// Used to clean up when the database save fails after the upload worked
async function deleteFile(path) {
  const token = await getAccessToken();

  await fetch("https://api.dropboxapi.com/2/files/delete_v2", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ path }),
  });
}

module.exports = { isConfigured, uploadFile, downloadFile, deleteFile, DropboxError };
