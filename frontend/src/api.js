// One place that talks to the backend. It always sends the session cookie.

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

// A sleeping free server can take about a minute to wake up; do not wait forever
const TIMEOUT_MS = 20000;
const UPLOAD_TIMEOUT_MS = 60000;

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.status = status;
    this.data = data; // the full JSON body, e.g. retry_after_seconds on a sign-in lock
  }
}

// True when the server could not be reached (no connection, timeout, or the hosting platform's
// own 502/503/504 page). Our own API always answers with JSON, so a JSON error is NOT a network error.
export function isNetworkError(error) {
  if (!(error instanceof ApiError)) return false;

  return (
    error.status === 0 ||
    ([502, 503, 504].includes(error.status) && !error.data)
  );
}

async function request(path, { method = "GET", headers, body, timeoutMs = TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response;

    try {
      response = await fetch(`${API_URL}${path}`, {
        method,
        credentials: "include",
        headers,
        body,
        signal: controller.signal,
      });
    } catch (error) {
      throw new ApiError(
        error.name === "AbortError"
          ? "The server is taking too long to respond. It may be waking up, please try again in a moment."
          : "Cannot reach the server. Please check your connection.",
        0,
      );
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      // the response was not JSON
    }

    if (!response.ok) {
      // The session ended (expired or signed out elsewhere): send the user back to the login page
      if (response.status === 401) {
        window.dispatchEvent(new Event("auth:expired"));
      }

      throw new ApiError(data?.message || `Request failed (${response.status}).`, response.status, data);
    }

    return data;
  } finally {
    clearTimeout(timer);
  }
}

// api("/api/tickets")
// api("/api/tickets", { method: "POST", body: { ... } })   body is sent as JSON
export function api(path, { method = "GET", body } = {}) {
  return request(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

// Uploads one file (the browser adds the multipart headers itself)
export function apiUpload(path, file) {
  const form = new FormData();
  form.append("file", file);

  return request(path, { method: "POST", body: form, timeoutMs: UPLOAD_TIMEOUT_MS });
}

// Address for a download link (the session cookie is sent along with the click)
export function downloadUrl(path) {
  return `${API_URL}${path}`;
}
