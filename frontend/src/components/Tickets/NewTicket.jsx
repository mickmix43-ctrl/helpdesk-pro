
import { useEffect, useState } from "react";
import { Send, ArrowLeft, LoaderCircle } from "lucide-react";

import { api, apiUpload, isNetworkError } from "../../api";
import { enqueueTicket, newId } from "../../offline/queue";
import { useAuth } from "../../auth/authContext";

// The department list is remembered so the form still works without a connection
const DEPARTMENT_CACHE_KEY = "helpdesk_departments";

function readDepartmentCache() {
  try {
    const rows = JSON.parse(localStorage.getItem(DEPARTMENT_CACHE_KEY));
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function writeDepartmentCache(rows) {
  try {
    localStorage.setItem(DEPARTMENT_CACHE_KEY, JSON.stringify(rows));
  } catch {
    // storage is not available: nothing to remember
  }
}

const MAX_FILES = 3;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

// The form starts with the signed-in person's details filled in
function buildInitialForm(user) {
  return {
    requester_name: user?.name ?? "",
    requester_email: user?.email ?? "",
    department_id: user?.department_id ? String(user.department_id) : "",
    category: "",
    priority: "Normal",
    location: "",
    issue_request: "",
  };
}

export default function NewTicket({ onCancel, onSuccess }) {
  const { user } = useAuth();
  const [form, setForm] = useState(() => buildInitialForm(user));
  const [departments, setDepartments] = useState([]);
  const [loadingDepartments, setLoadingDepartments] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState("");

  useEffect(() => {
    async function loadDepartments() {
      try {
        const result = await api("/api/departments");

        writeDepartmentCache(result.data);
        setDepartments(result.data);
      } catch (err) {
        const saved = readDepartmentCache();

        if (isNetworkError(err) && saved.length > 0) {
          // Offline: use the list saved the last time it loaded
          setDepartments(saved);
        } else {
          setError(err.message);
        }
      } finally {
        setLoadingDepartments(false);
      }
    }

    loadDepartments();
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  function handleFiles(event) {
    const chosen = Array.from(event.target.files);

    if (chosen.length > MAX_FILES) {
      setFileError(`Please choose at most ${MAX_FILES} files.`);
      setFiles([]);
      event.target.value = "";
      return;
    }

    if (chosen.some((file) => file.size > MAX_FILE_BYTES)) {
      setFileError("Each file must be 5 MB or smaller.");
      setFiles([]);
      event.target.value = "";
      return;
    }

    setFileError("");
    setFiles(chosen);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    // Sent with the ticket so that a retry can never create a second copy
    const clientRequestId = newId();

    try {
      const result = await api("/api/tickets", {
        method: "POST",
        body: { ...form, client_request_id: clientRequestId },
      });

      // The ticket exists now. Upload the chosen files one by one (a failed file does not undo the ticket)
      const failed = [];

      for (const file of files) {
        try {
          await apiUpload(`/api/tickets/${result.data.ticket_id}/attachments`, file);
        } catch (uploadError) {
          failed.push(`${file.name} (${uploadError.message})`);
        }
      }

      onSuccess(
        result.data,
        failed.length > 0
          ? `The ticket was created, but these files could not be uploaded: ${failed.join("; ")}. You can add them from the ticket page.`
          : "",
      );
      setForm(buildInitialForm(user));
      setFiles([]);
    } catch (err) {
      if (isNetworkError(err)) {
        // The server cannot be reached: keep the ticket on this device and send it later
        try {
          await enqueueTicket({
            id: clientRequestId,
            userId: user.employee_id,
            form,
            files,
          });

          onSuccess({ queued: true }, "");
          setForm(buildInitialForm(user));
          setFiles([]);
        } catch {
          setError(
            "The server cannot be reached and this device could not save the ticket. Please try again later.",
          );
        }
      } else {
        setError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  return (
    <div className="mx-auto max-w-4xl">
      <button
        onClick={onCancel}
        className="mb-5 flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"
      >
        <ArrowLeft size={18} />
        Back
      </button>

      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-800">
          Create IT Ticket
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Report your IT issue to the support team.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label className="text-sm font-medium text-slate-700">
              Requester Name *
            </label>
            <input
              name="requester_name"
              value={form.requester_name}
              onChange={handleChange}
              required
              maxLength={150}
              placeholder="Enter your name"
              className={inputClass}
            />
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              type="email"
              name="requester_email"
              value={form.requester_email}
              onChange={handleChange}
              maxLength={150}
              placeholder="name@company.com"
              className={inputClass}
            />
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">
              Department *
            </label>
            <select
              name="department_id"
              value={form.department_id}
              onChange={handleChange}
              required
              disabled={loadingDepartments}
              className={inputClass}
            >
              <option value="">
                {loadingDepartments
                  ? "Loading departments..."
                  : "Select department"}
              </option>

              {departments.map((department) => (
                <option
                  key={department.department_id}
                  value={department.department_id}
                >
                  {department.department_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">
              Category *
            </label>
            <select
              name="category"
              value={form.category}
              onChange={handleChange}
              required
              className={inputClass}
            >
              <option value="">Select category</option>
              <option value="Hardware">Hardware</option>
              <option value="Software">Software</option>
              <option value="Network">Network</option>
              <option value="Printer">Printer</option>
              <option value="Email">Email</option>
              <option value="Account">Account / Password</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">
              Priority *
            </label>
            <select
              name="priority"
              value={form.priority}
              onChange={handleChange}
              required
              className={inputClass}
            >
              <option value="Low">Low</option>
              <option value="Normal">Normal</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">
              Location *
            </label>
            <input
              name="location"
              value={form.location}
              onChange={handleChange}
              required
              maxLength={150}
              placeholder="Building / Floor / Machine"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className="text-sm font-medium text-slate-700">
            Issue Description *
          </label>
          <textarea
            name="issue_request"
            value={form.issue_request}
            onChange={handleChange}
            required
            rows={5}
            maxLength={5000}
            placeholder="Please describe the problem..."
            className={inputClass}
          />
          <p className="mt-1 text-xs text-slate-400">
            Describe what happened and any error messages.
          </p>
        </div>

        <div>
          <label className="text-sm font-medium text-slate-700">
            Attachments (optional)
          </label>
          <input
            type="file"
            multiple
            accept=".png,.jpg,.jpeg,.gif,.pdf,.txt,.log"
            onChange={handleFiles}
            className="mt-1 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-slate-200"
          />
          <p className="mt-1 text-xs text-slate-400">
            Up to {MAX_FILES} files, 5 MB each (png, jpg, gif, pdf, txt, log).
          </p>
          {fileError && <p className="mt-1 text-xs text-red-600">{fileError}</p>}
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse justify-end gap-3 border-t border-slate-100 pt-5 sm:flex-row">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={submitting || loadingDepartments}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <LoaderCircle size={17} className="animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <Send size={17} />
                Submit Ticket
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
