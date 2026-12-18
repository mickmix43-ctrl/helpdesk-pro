import { Search } from "lucide-react";

function StatusBadge({ status }) {
  const styles = {
    Open: "bg-blue-50 text-blue-700",
    "In Progress": "bg-amber-50 text-amber-700",
    Pending: "bg-purple-50 text-purple-700",
    Resolved: "bg-emerald-50 text-emerald-700",
    Closed: "bg-slate-100 text-slate-600",
    Cancelled: "bg-red-50 text-red-700",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-medium ${
        styles[status] || "bg-slate-100 text-slate-600"
      }`}
    >
      {status || "Unknown"}
    </span>
  );
}

function PriorityBadge({ priority }) {
  const styles = {
    Urgent: "text-red-600",
    High: "text-orange-600",
    Normal: "text-blue-600",
    Low: "text-slate-500",
  };

  return (
    <span className={`text-sm font-medium ${styles[priority] || ""}`}>
      {priority}
    </span>
  );
}

function formatDate(value) {
  if (!value) return "-";

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString();
}

// tickets = ข้อมูลจาก GET /api/tickets (ticket_id, ticket_no, requester_name, ...)
export default function TicketTable({ tickets, search, onSearch, onOpen }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold text-slate-800">Recent Tickets</h2>
          <p className="mt-1 text-sm text-slate-500">
            Latest IT support requests
          </p>
        </div>

        <div className="relative">
          <Search
            size={17}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />

          <input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search tickets..."
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 sm:w-64"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-4">Ticket</th>
              <th className="px-5 py-4">Requester</th>
              <th className="px-5 py-4">Department</th>
              <th className="px-5 py-4">Priority</th>
              <th className="px-5 py-4">Status</th>
              <th className="px-5 py-4">Date</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {tickets.map((ticket) => (
              <tr key={ticket.ticket_id} className="hover:bg-slate-50">
                <td className="px-5 py-4">
                  <button
                    onClick={() => onOpen?.(ticket.ticket_id)}
                    className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {ticket.ticket_no}
                  </button>
                  <p className="mt-1 max-w-xs truncate text-sm text-slate-700">
                    {ticket.issue_request}
                  </p>
                </td>

                <td className="px-5 py-4 text-sm text-slate-600">
                  {ticket.requester_name}
                </td>

                <td className="px-5 py-4 text-sm text-slate-600">
                  {ticket.department_name || "-"}
                </td>

                <td className="px-5 py-4">
                  <PriorityBadge priority={ticket.priority} />
                </td>

                <td className="px-5 py-4">
                  <StatusBadge status={ticket.status} />
                </td>

                <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-500">
                  {formatDate(ticket.date_reported)}
                </td>
              </tr>
            ))}

            {tickets.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-10 text-center text-sm text-slate-400"
                >
                  No tickets found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
