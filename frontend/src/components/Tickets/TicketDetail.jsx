import { useEffect, useState } from "react";
import RepairLog from "../RepairLog/RepairLog";
import AttachmentsPanel from "../AttachmentsPanel";
import StatusControl from "../StatusControl/StatusControl";
import { api } from "../../api";
import { useAuth } from "../../auth/authContext";

import {
  ArrowLeft,
  User,
  Building2,
  MapPin,
  CalendarDays,
  Tag,
  AlertTriangle,
  FileText,
  LoaderCircle,
} from "lucide-react";

function InfoItem({ icon: Icon, label, value }) {
  return (
    <div className="flex gap-3">
      <div className="rounded-lg bg-slate-100 p-2 text-slate-500">
        <Icon size={18} />
      </div>

      <div className="min-w-0">
        <p className="text-xs text-slate-500">{label}</p>
        <p className="mt-1 break-words text-sm font-medium text-slate-800">
          {value || "-"}
        </p>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = {
    Open: "bg-blue-100 text-blue-700",
    "In Progress": "bg-amber-100 text-amber-700",
    Pending: "bg-purple-100 text-purple-700",
    Resolved: "bg-emerald-100 text-emerald-700",
    Closed: "bg-slate-100 text-slate-600",
    Cancelled: "bg-red-100 text-red-700",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-semibold ${
        styles[status] || "bg-slate-100 text-slate-600"
      }`}
    >
      {status || "Unknown"}
    </span>
  );
}

function PriorityBadge({ priority }) {
  const styles = {
    Urgent: "bg-red-100 text-red-700",
    High: "bg-orange-100 text-orange-700",
    Normal: "bg-blue-100 text-blue-700",
    Low: "bg-slate-100 text-slate-600",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-semibold ${
        styles[priority] || "bg-slate-100 text-slate-600"
      }`}
    >
      {priority || "Unknown"}
    </span>
  );
}

export default function TicketDetail({ ticketId, onBack }) {
  const { isStaff } = useAuth();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [ticketReloadKey, setTicketReloadKey] = useState(0);

  // Status changed in StatusControl: update the screen at once, then reload the real data
  function handleStatusUpdated(updatedTicket) {
    setTicket((prev) => ({
      ...prev,
      status: updatedTicket.status,
    }));
    setHistoryRefreshKey((k) => k + 1);
    setTicketReloadKey((k) => k + 1);
  }

  // Saved from the repair log form: reload the ticket
  function handleRepairSaved() {
    setTicketReloadKey((k) => k + 1);
  }

  useEffect(() => {
    let ignore = false;

    async function fetchTicket() {
      try {
        const result = await api(`/api/tickets/${ticketId}`);

        if (!ignore) {
          setTicket(result.data);
          setError("");
        }
      } catch (err) {
        if (!ignore) setError(err.message);
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    fetchTicket();

    return () => {
      ignore = true;
    };
  }, [ticketId, ticketReloadKey]);

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-slate-500">
        <LoaderCircle className="animate-spin" size={22} />
        Loading ticket details...
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
        <p className="text-red-600">{error || "Ticket not found."}</p>

        <button
          onClick={onBack}
          className="mt-4 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50"
        >
          Back to Tickets
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Back Button */}
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"
      >
        <ArrowLeft size={18} />
        Back to Tickets
      </button>

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-blue-600 font-medium">
            {ticket.ticket_no}
          </p>

          <h1 className="mt-1 text-2xl font-bold text-slate-800">
            Ticket Details
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Review IT support request information
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
        </div>
      </div>

      {/* Main Information */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Left Side */}
        <div className="space-y-6 xl:col-span-2">
          {/* Request Information */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="mb-5 flex items-center gap-2 border-b pb-4">
              <FileText size={20} className="text-blue-600" />
              <h2 className="font-semibold text-slate-800">
                Request Information
              </h2>
            </div>

            <div>
              <p className="text-xs text-slate-500">Issue / Request</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-700">
                {ticket.issue_request || "No description provided."}
              </p>
            </div>
          </div>

          <AttachmentsPanel key={`files-${ticket.ticket_id}`} ticketId={ticket.ticket_id} />

          {/* Only IT staff can change the status */}
          {isStaff && (
            <StatusControl
              key={ticket.ticket_id}
              ticket={ticket}
              onStatusUpdated={handleStatusUpdated}
            />
          )}

          <RepairLog
            key={ticket.ticket_id}
            ticketId={ticket.ticket_id}
            refreshKey={historyRefreshKey}
            onSaved={handleRepairSaved}
            readOnly={!isStaff}
          />
          
          {/* Requester */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="mb-5 flex items-center gap-2 border-b pb-4">
              <User size={20} className="text-blue-600" />
              <h2 className="font-semibold text-slate-800">
                Requester Information
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <InfoItem
                icon={User}
                label="Requester Name"
                value={ticket.requester_name}
              />

              <InfoItem
                icon={Building2}
                label="Department"
                value={ticket.department_name}
              />

              <InfoItem
                icon={MapPin}
                label="Location"
                value={ticket.location}
              />

              <InfoItem icon={Tag} label="Category" value={ticket.category} />

              <InfoItem
                icon={CalendarDays}
                label="Reported Date"
                value={
                  ticket.date_reported
                    ? new Date(ticket.date_reported).toLocaleString()
                    : "-"
                }
              />

              <InfoItem
                icon={AlertTriangle}
                label="Priority"
                value={ticket.priority}
              />
            </div>

            {ticket.requester_email && (
              <div className="mt-5 border-t pt-4">
                <p className="text-xs text-slate-500">Email</p>
                <p className="mt-1 text-sm text-blue-600">
                  {ticket.requester_email}
                </p>
              </div>
            )}
          </div>
        </div>

          
        {/* <RepairLog ticketId={ticket.ticket_id} /> */}

        {/* Right Side */}
        <div className="space-y-6">
          {/* Ticket Overview */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-semibold text-slate-800">Ticket Overview</h2>

            <div className="mt-5 space-y-4">
              <div>
                <p className="text-xs text-slate-500">Ticket Number</p>
                <p className="mt-1 font-semibold text-blue-600">
                  {ticket.ticket_no}
                </p>
              </div>

              <div className="border-t pt-4">
                <p className="text-xs text-slate-500">Status</p>
                <div className="mt-2">
                  <StatusBadge status={ticket.status} />
                </div>
              </div>

              <div className="border-t pt-4">
                <p className="text-xs text-slate-500">Priority</p>
                <div className="mt-2">
                  <PriorityBadge priority={ticket.priority} />
                </div>
              </div>

              <div className="border-t pt-4">
                <p className="text-xs text-slate-500">Assigned IT</p>
                <p className="mt-1 text-sm font-medium text-slate-700">
                  {ticket.assigned_to || "Not assigned"}
                </p>
              </div>
            </div>
          </div>

          {/* Resolution */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-semibold text-slate-800">Resolution</h2>

            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">
              {ticket.resolution || "No resolution recorded yet."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}