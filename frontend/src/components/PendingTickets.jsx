import { useEffect, useState } from "react";
import { CheckCircle2, CloudOff, LoaderCircle, Send, Trash2 } from "lucide-react";
import { useOfflineQueue } from "../offline/useOfflineQueue";
import { removeQueued } from "../offline/queue";
import { syncQueue } from "../offline/sync";

// Tickets written while the server could not be reached, and what happens to them
export default function PendingTickets({ userId, onSent }) {
  const items = useOfflineQueue(userId);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);

  // The background sync announces what it sent
  useEffect(() => {
    function handleSent(event) {
      setNotice(event.detail);
      onSent?.();
    }

    window.addEventListener("offline-queue:sent", handleSent);

    return () => window.removeEventListener("offline-queue:sent", handleSent);
  }, [onSent]);

  // Hide the "sent" message after a few seconds
  useEffect(() => {
    if (!notice) return undefined;

    const timer = setTimeout(() => setNotice(null), 10000);

    return () => clearTimeout(timer);
  }, [notice]);

  async function sendNow() {
    setSending(true);

    try {
      await syncQueue(userId);
    } finally {
      setSending(false);
    }
  }

  async function discard(item) {
    if (!window.confirm("Discard this ticket? It has not been sent and cannot be recovered.")) {
      return;
    }

    try {
      await removeQueued(item.id);
    } catch {
      // nothing else to do: the list refreshes by itself
    }
  }

  if (items.length === 0 && !notice) return null;

  return (
    <div className="space-y-3">
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {notice.count > 0 && (
            <p className="flex items-center gap-2 font-medium">
              <CheckCircle2 size={16} />
              {notice.count} saved {notice.count === 1 ? "ticket was" : "tickets were"} sent.
            </p>
          )}

          {notice.warnings.map((warning) => (
            <p key={warning} className="mt-1 text-amber-800">
              {warning}
            </p>
          ))}
        </div>
      )}

      {items.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold text-amber-900">
              <CloudOff size={18} />
              Waiting to send ({items.length})
            </div>

            <button
              type="button"
              onClick={sendNow}
              disabled={sending}
              className="flex items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {sending ? (
                <>
                  <LoaderCircle size={16} className="animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send size={16} />
                  Send now
                </>
              )}
            </button>
          </div>

          <p className="mt-1 text-xs text-amber-800">
            These tickets are stored on this device. They are sent automatically when the connection is back.
          </p>

          <ul className="mt-4 divide-y divide-amber-200">
            {items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {item.form.issue_request}
                  </p>

                  <p className="mt-1 text-xs text-slate-600">
                    {item.form.category} · {item.form.priority} · saved{" "}
                    {new Date(item.createdAt).toLocaleString()}
                    {item.files.length > 0 ? ` · ${item.files.length} file(s)` : ""}
                  </p>

                  <p className={`mt-1 text-xs ${item.error ? "text-red-700" : "text-amber-800"}`}>
                    {item.error
                      ? `Not accepted by the server: ${item.error}`
                      : item.ticketNo
                        ? `Created as ${item.ticketNo}. The files are still waiting.`
                        : "Waiting for a connection"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => discard(item)}
                  title="Discard"
                  className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-amber-100 hover:text-red-600"
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
