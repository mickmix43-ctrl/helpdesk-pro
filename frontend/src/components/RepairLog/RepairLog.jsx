import { useEffect, useState } from "react";
import { Send, LoaderCircle, History, Wrench } from "lucide-react";
import { api } from "../../api";

const initialForm = {
  update_type: "Work Log",
  update_summary: "",
  diagnosis: "",
  action_taken: "",
  solution_detail: "",
  part_used: "",
  downtime_minutes: "0",
  attachment_url: "",
  next_action: "",
  internal_note: "",
};

const typeOptions = ["Work Log", "Diagnosis", "Parts", "Resolution"];

// readOnly = requesters see the history but cannot add updates
export default function RepairLog({ ticketId, onSaved, refreshKey, readOnly = false }) {
  const [form, setForm] = useState(initialForm);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  
  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const result = await api(`/api/tickets/${ticketId}/updates`);

        const rows = Array.isArray(result) ? result : result.data;
        if (!Array.isArray(rows)) {
          throw new Error("Unexpected API response format.");
        }

        if (!ignore) {
          setHistory(rows);
          setError("");
        }
      } catch (err) {
        if (!ignore) setError(err.message);
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    load();

    return () => {
      ignore = true;
    };
  }, [ticketId, reloadKey, refreshKey]);

  function handleChange(e) {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.action_taken.trim()) {
      setError("Action Taken is required.");
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        ...form,
        downtime_minutes: Number(form.downtime_minutes),
        update_summary: form.update_summary || null,
        diagnosis: form.diagnosis || null,
        solution_detail: form.solution_detail || null,
        part_used: form.part_used || null,
        attachment_url: form.attachment_url || null,
        next_action: form.next_action || null,
        internal_note: form.internal_note || null,
      };

      await api(`/api/tickets/${ticketId}/updates`, {
        method: "POST",
        body: payload,
      });

      setSuccess("IT Update saved successfully.");
      setForm(initialForm);

      setReloadKey((k) => k + 1);
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function formatDate(value) {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleString();
  }

  return (
    <div className="space-y-6">
      {/* IT Update Form (staff only) */}
      {!readOnly && (
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-5 flex items-center gap-2 border-b pb-4">
          <Wrench className="text-blue-600" size={20} />
          <h2 className="font-semibold text-slate-800">Add IT Update</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Type */}
          <div>
            <label className="text-sm font-medium">Update Type</label>

            <select
              name="update_type"
              value={form.update_type}
              onChange={handleChange}
              className={inputClass}
            >
              {typeOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          {/* Summary */}
          <div>
            <label className="text-sm font-medium">Update Summary</label>

            <input
              name="update_summary"
              value={form.update_summary}
              onChange={handleChange}
              placeholder="Short summary of this update"
              className={inputClass}
            />
          </div>

          {/* Diagnosis */}
          <div>
            <label className="text-sm font-medium">Diagnosis</label>

            <textarea
              name="diagnosis"
              value={form.diagnosis}
              onChange={handleChange}
              rows={2}
              placeholder="What was the cause of the problem?"
              className={inputClass}
            />
          </div>

          {/* Action Taken */}
          <div>
            <label className="text-sm font-medium">Action Taken *</label>

            <textarea
              name="action_taken"
              value={form.action_taken}
              onChange={handleChange}
              required
              rows={3}
              placeholder="What troubleshooting or repair did you perform?"
              className={inputClass}
            />
          </div>

          {/* Solution */}
          <div>
            <label className="text-sm font-medium">Solution Detail</label>

            <textarea
              name="solution_detail"
              value={form.solution_detail}
              onChange={handleChange}
              rows={2}
              placeholder="What was the result?"
              className={inputClass}
            />
          </div>

          {/* Parts and Downtime */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium">Part Used</label>

              <input
                name="part_used"
                value={form.part_used}
                onChange={handleChange}
                placeholder="None / RAM / Cable / SSD"
                className={inputClass}
              />
            </div>

            <div>
              <label className="text-sm font-medium">Downtime (Minutes)</label>

              <input
                type="number"
                name="downtime_minutes"
                min="0"
                step="1"
                value={form.downtime_minutes}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
          </div>

          {/* Attachment */}
          <div>
            <label className="text-sm font-medium">Attachment URL</label>

            <input
              type="url"
              name="attachment_url"
              value={form.attachment_url}
              onChange={handleChange}
              placeholder="https://... (optional)"
              className={inputClass}
            />
          </div>

          {/* Next Action */}
          <div>
            <label className="text-sm font-medium">Next Action</label>

            <textarea
              name="next_action"
              value={form.next_action}
              onChange={handleChange}
              rows={2}
              placeholder="Follow-up work required"
              className={inputClass}
            />
          </div>

          {/* Internal Note */}
          <div>
            <label className="text-sm font-medium">Internal Note</label>

            <textarea
              name="internal_note"
              value={form.internal_note}
              onChange={handleChange}
              rows={2}
              placeholder="Internal IT information"
              className={inputClass}
            />
          </div>

          {/* Messages */}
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

          {/* Submit */}
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <LoaderCircle className="animate-spin" size={17} />
                Saving...
              </>
            ) : (
              <>
                <Send size={17} />
                Save IT Update
              </>
            )}
          </button>
        </form>
      </div>
      )}


      {/* Repair History แยกออกไปอยู่ทางขวา*/}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-5 flex items-center gap-2 border-b pb-4">
          <History className="text-blue-600" size={20} />
          <h2 className="font-semibold text-slate-800">
            Repair History ({history.length})
          </h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-slate-500">
            <LoaderCircle className="animate-spin" size={20} />
            Loading history...
          </div>
        ) : history.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">
            No IT updates recorded yet.
          </div>
        ) : (
          <div className="space-y-5">
            {history.map((item) => (
              <div
                key={item.update_id}
                className="relative border-l-2 border-blue-200 pl-5 pb-5"
              >
                <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-blue-500" />

                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                    {item.update_type}
                  </span>

                  <span className="text-xs text-slate-400">
                    {formatDate(item.update_at)}
                  </span>
                </div>

                <p className="mt-2 text-sm font-medium text-slate-800">
                  Updated by: {item.updated_by_name ?? item.updated_by ?? "-"}
                </p>

                {item.update_summary && (
                  <p className="mt-2 text-sm font-semibold text-slate-800">
                    {item.update_summary}
                  </p>
                )}

                {item.previous_status &&
                  item.new_status &&
                  item.previous_status !== item.new_status && (
                  <p className="mt-2 text-xs text-slate-500">
                    Status: {item.previous_status} → {item.new_status}
                  </p>
                )}

                {item.diagnosis && (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-slate-500">
                      Diagnosis
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                      {item.diagnosis}
                    </p>
                  </div>
                )}

                <div className="mt-3">
                  <p className="text-xs font-medium text-slate-500">
                    Action Taken
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                    {item.action_taken}
                  </p>
                </div>

                {item.solution_detail && (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-slate-500">
                      Solution Detail
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                      {item.solution_detail}
                    </p>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
                  {item.part_used && <span>Part Used: {item.part_used}</span>}
                  <span>Downtime: {item.downtime_minutes ?? 0} min</span>
                </div>

                {item.next_action && (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-slate-500">
                      Next Action
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                      {item.next_action}
                    </p>
                  </div>
                )}

                {item.attachment_url && /^https?:\/\//i.test(item.attachment_url) && (
                  <a
                    href={item.attachment_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-block text-sm text-blue-600 hover:underline"
                  >
                    View Attachment
                  </a>
                )}

                {item.internal_note && (
                  <div className="mt-3 rounded-lg bg-slate-50 p-3">
                    <p className="text-xs font-medium text-slate-500">
                      Internal Note
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                      {item.internal_note}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
