import { useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { api } from "../../api";
import { useAuth } from "../../auth/authContext";

// Must match STATUS_TRANSITIONS in backend/routes/ticketRoutes.js
const transitions = {
  Open: ["In Progress", "Cancelled"],
  "In Progress": ["Pending", "Resolved", "Cancelled"],
  Pending: ["In Progress", "Resolved", "Cancelled"],
  Resolved: ["Closed"],
  Closed: [],
  Cancelled: [],
};

const ALL_STATUSES = Object.keys(transitions);

export default function StatusControl({ ticket, onStatusUpdated }) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [newStatus, setNewStatus] = useState("");
  const [summary, setSummary] = useState("");
  const [override, setOverride] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const currentStatus = ticket?.status ?? "Open";

  // Admins can switch on "override" to skip the normal workflow
  const availableStatuses = override
    ? ALL_STATUSES.filter((status) => status !== currentStatus)
    : transitions[currentStatus] || [];

  function handleOverrideChange(event) {
    setOverride(event.target.checked);
    setNewStatus("");
  }

  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!newStatus) {
      setError("Please select a new status.");
      return;
    }

    setLoading(true);

    try {
      const result = await api(`/api/tickets/${ticket.ticket_id}/status`, {
        method: "PATCH",
        body: {
          new_status: newStatus,
          update_summary: summary.trim() || null,
          force: override,
        },
      });

      setSuccess(`Status updated to ${newStatus}.`);
      setNewStatus("");
      setSummary("");

      // Tell the ticket page that the status changed
      onStatusUpdated?.(result.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="mb-4 font-semibold text-slate-800">Ticket Status</h2>

      <div className="mb-4">
        <p className="text-sm text-slate-500">Current Status</p>

        <div className="mt-1">
          <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-blue-700">
            {currentStatus}
          </span>
        </div>
      </div>

      {availableStatuses.length === 0 && !isAdmin ? (
        <p className="text-sm text-slate-500">
          This ticket cannot be changed to another status.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {isAdmin && (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={override}
                onChange={handleOverrideChange}
              />
              Admin override: allow any status
            </label>
          )}

          <div>
            <label className="text-sm font-medium">Change Status To</label>

            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
              required
              className={inputClass}
            >
              <option value="">-- Select new status --</option>

              {availableStatuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          {/* อยากให้ Update Summary ขึ้นเฉพาะเวลากดเลือก choose Pending แต่ยังไม่ได้กดอัพเดทนะ แล้วให้ Update Summary เด้งขึ้นมา */}
          <div>
            <label className="text-sm font-medium">Update Summary</label>
            <textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              rows={2}
              placeholder="Reason for status change (optional)"
              className={inputClass}
            />
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {success && (
            <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !newStatus}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <>
                <LoaderCircle size={16} className="animate-spin" />
                Updating...
              </>
            ) : (
              <>
                <RefreshCw size={16} />
                Update Status
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
