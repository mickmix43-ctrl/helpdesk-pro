import { api, apiUpload, isNetworkError } from "../api";
import { listQueued, removeQueued, updateQueued } from "./queue";

let running = false; // one sync at a time

// Sends one waiting ticket. Returns "sent", "offline" (try again later) or "failed" (server said no).
async function processItem(item, warnings) {
  let current = item;

  // 1) Create the ticket (skipped when it was already created on an earlier attempt)
  if (!current.ticketId) {
    try {
      const result = await api("/api/tickets", {
        method: "POST",
        body: { ...current.form, client_request_id: current.id },
      });

      current = { ...current, ticketId: result.data.ticket_id, ticketNo: result.data.ticket_no };
      await updateQueued(current);
    } catch (error) {
      // No connection, or the sign-in ended: keep it and try again later
      if (isNetworkError(error) || error.status === 401) return "offline";

      // The server refused it (for example a missing field): keep it so the user can read the reason
      await updateQueued({ ...current, error: error.message });
      return "failed";
    }
  }

  // 2) Upload the chosen files
  const remaining = [];
  let offline = false;

  for (const file of current.files) {
    if (offline) {
      remaining.push(file);
      continue;
    }

    try {
      await apiUpload(`/api/tickets/${current.ticketId}/attachments`, file);
    } catch (error) {
      if (isNetworkError(error) || error.status === 401) {
        offline = true;
        remaining.push(file);
      } else {
        warnings.push(`${current.ticketNo}: ${file.name} could not be uploaded (${error.message})`);
      }
    }
  }

  if (offline) {
    await updateQueued({ ...current, files: remaining });
    return "offline";
  }

  await removeQueued(current.id);
  return "sent";
}

export async function syncQueue(userId) {
  if (running) return;
  running = true;

  let sent = 0;
  const warnings = [];

  try {
    const items = await listQueued(userId);

    for (const item of items) {
      if (item.error) continue; // refused by the server: waits until the user discards it

      const outcome = await processItem(item, warnings);

      if (outcome === "sent") sent += 1;
      if (outcome === "offline") break; // still no connection: stop, try again later
    }
  } finally {
    running = false;
  }

  if (sent > 0 || warnings.length > 0) {
    window.dispatchEvent(new CustomEvent("offline-queue:sent", { detail: { count: sent, warnings } }));
  }
}
