import { useEffect, useRef, useState } from "react";
import { Download, FileText, Image as ImageIcon, LoaderCircle, Paperclip, Upload } from "lucide-react";
import { api, apiUpload, downloadUrl } from "../api";

const ACCEPT = ".png,.jpg,.jpeg,.gif,.pdf,.txt,.log";
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AttachmentsPanel({ ticketId }) {
  const [files, setFiles] = useState([]);
  const [storageEnabled, setStorageEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const result = await api(`/api/tickets/${ticketId}/attachments`);

        if (!ignore) {
          setFiles(result.data);
          setStorageEnabled(result.storage_enabled);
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
  }, [ticketId, reloadKey]);

  async function handleChoose(event) {
    const file = event.target.files[0];
    event.target.value = ""; // allows choosing the same file again later

    if (!file) return;

    setError("");

    if (file.size > MAX_FILE_BYTES) {
      setError("The file is too large (maximum 5 MB).");
      return;
    }

    setUploading(true);

    try {
      await apiUpload(`/api/tickets/${ticketId}/attachments`, file);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="mb-5 flex items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-2">
          <Paperclip size={20} className="text-blue-600" />
          <h2 className="font-semibold text-slate-800">Attachments</h2>
        </div>

        {storageEnabled && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              onChange={handleChoose}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <LoaderCircle size={16} className="animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload size={16} />
                  Add file
                </>
              )}
            </button>
          </>
        )}
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading attachments...</p>
      ) : files.length === 0 ? (
        <p className="text-sm text-slate-500">No files attached.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {files.map((file) => {
            const Icon = file.content_type.startsWith("image/") ? ImageIcon : FileText;

            return (
              <li key={file.attachment_id} className="flex items-center gap-3 py-3">
                <div className="rounded-lg bg-slate-100 p-2 text-slate-500">
                  <Icon size={18} />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {file.original_name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatSize(file.size_bytes)}
                    {file.uploaded_by_name ? ` · ${file.uploaded_by_name}` : ""}
                    {file.created_at ? ` · ${new Date(file.created_at).toLocaleString()}` : ""}
                  </p>
                </div>

                <a
                  href={downloadUrl(`/api/attachments/${file.attachment_id}/download`)}
                  className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-blue-600 hover:bg-blue-50"
                >
                  <Download size={16} />
                  Download
                </a>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-4 text-xs text-slate-400">
        {storageEnabled
          ? "Up to 5 MB each. Allowed: png, jpg, gif, pdf, txt, log."
          : "File uploads are turned off on this server."}
      </p>
    </div>
  );
}
