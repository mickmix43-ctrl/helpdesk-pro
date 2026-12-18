import { useEffect, useState } from "react";
import { Search, RefreshCw, Eye, LoaderCircle } from "lucide-react";
import { api } from "../../api";
import { useAuth } from "../../auth/authContext";
import PendingTickets from "../PendingTickets";

export default function TicketsList({ onView }) {
  const { user, isStaff } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [autoRefreshKey, setAutoRefreshKey] = useState(0);

  // Load tickets from the backend
  // refreshKey      = the user pressed Refresh (shows a spinner)
  // autoRefreshKey  = quiet background reload (no flicker)
  useEffect(() => {
    let ignore = false;

    async function loadTickets() {
      try {
        const data = await api("/api/tickets");

        if (!ignore) {
          setTickets(data);
          setError("");
        }
      } catch (err) {
        console.error(err);
        if (!ignore) {
          setError("Unable to load tickets. Please check Backend.");
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadTickets();

    return () => {
      ignore = true;
    };
  }, [refreshKey, autoRefreshKey]);

  // Reload automatically: every 30 seconds and when the user returns to this window or tab
  useEffect(() => {
    function autoRefresh() {
      if (document.visibilityState === "visible") {
        setAutoRefreshKey((prev) => prev + 1);
      }
    }

    const timer = setInterval(autoRefresh, 30000);
    window.addEventListener("focus", autoRefresh);
    document.addEventListener("visibilitychange", autoRefresh);

    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", autoRefresh);
      document.removeEventListener("visibilitychange", autoRefresh);
    };
  }, []);

  function handleManualRefresh() {
    setLoading(true);
    setRefreshKey((prev) => prev + 1);
  }

  // Search tickets
  const filteredTickets = tickets.filter((ticket) => {
    const keyword = search.toLowerCase();

    return (
      ticket.ticket_no?.toLowerCase().includes(keyword) ||
      ticket.requester_name?.toLowerCase().includes(keyword) ||
      ticket.department_name?.toLowerCase().includes(keyword) ||
      ticket.category?.toLowerCase().includes(keyword) ||
      ticket.status?.toLowerCase().includes(keyword) ||
      ticket.location?.toLowerCase().includes(keyword)
    );
  });

  // Priority colours
  const priorityStyle = {
    Urgent: "bg-red-100 text-red-700",
    High: "bg-orange-100 text-orange-700",
    Normal: "bg-blue-100 text-blue-700",
    Low: "bg-gray-100 text-gray-600",
  };

  // Status colours
  const statusStyle = {
    Open: "bg-blue-100 text-blue-700",
    "In Progress": "bg-amber-100 text-amber-700",
    Pending: "bg-purple-100 text-purple-700",
    Resolved: "bg-green-100 text-green-700",
    Closed: "bg-gray-100 text-gray-600",
    Cancelled: "bg-red-100 text-red-700",
  };

  return (
    <div className="space-y-6">
      {/* Tickets written offline that have not been sent yet */}
      <PendingTickets
        userId={user.employee_id}
        onSent={() => setAutoRefreshKey((prev) => prev + 1)}
      />

      {/* Header */}
      <div
        className="flex flex-col sm:flex-row sm:items-center
                      sm:justify-between gap-4"
      >
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            {isStaff ? "Tickets" : "My Tickets"}
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {isStaff
              ? "Manage and track IT support requests"
              : "Track the requests you have submitted"}
          </p>
        </div>

        <button
          onClick={handleManualRefresh}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2
             bg-white border rounded-lg
             hover:bg-gray-50
             disabled:opacity-50
             disabled:cursor-not-allowed"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />

          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* Search & Total */}
      <div className="bg-white rounded-xl border p-4">
        <div
          className="flex flex-col sm:flex-row gap-4
                        sm:items-center sm:justify-between"
        >
          <div className="relative w-full sm:max-w-md">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2
                         text-gray-400"
              size={18}
            />

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket, requester, department..."
              className="w-full border rounded-lg pl-10 pr-4 py-2
                         outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="text-sm text-gray-500">
            Total Tickets:{" "}
            <span className="font-bold text-gray-800">{tickets.length}</span>
          </div>
        </div>
      </div>

      {error && tickets.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-700">
          Unable to refresh. Showing the last loaded data.
        </div>
      )}

      {/* Ticket Table */}
      <div className="bg-white border rounded-xl overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center gap-2 p-12">
            <LoaderCircle className="animate-spin" size={20} />
            <span>Loading tickets...</span>
          </div>
        ) : error && tickets.length === 0 ? (
          <div className="p-8 text-center text-red-600">
            {error}
            <button
              onClick={handleManualRefresh}
              className="block mx-auto mt-3 underline"
            >
              Try Again
            </button>
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            No tickets found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-4 py-3">Ticket No.</th>
                  <th className="px-4 py-3">Requester</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y">
                {filteredTickets.map((ticket) => (
                  <tr key={ticket.ticket_id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-blue-600">
                      <button
                        onClick={() => onView(ticket.ticket_id)}
                        className="font-medium text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        {ticket.ticket_no}
                      </button>
                    </td>

                    <td className="px-4 py-3">{ticket.requester_name}</td>

                    <td className="px-4 py-3">
                      {ticket.department_name || "-"}
                    </td>

                    <td className="px-4 py-3">{ticket.category}</td>

                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium
                          ${priorityStyle[ticket.priority] || ""}`}
                      >
                        {ticket.priority}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium
                          ${statusStyle[ticket.status] || ""}`}
                      >
                        {ticket.status}
                      </span>
                    </td>

                    <td className="px-4 py-3">{ticket.location || "-"}</td>

                    <td className="px-4 py-3">
                      <button
                        title="View ticket"
                        onClick={() => onView(ticket.ticket_id)}
                        className="p-2 text-gray-500 
                                   hover:text-blue-600"
                      >
                        <Eye size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Footer */}
      {!loading && (!error || tickets.length > 0) && (
        <div className="text-sm text-gray-500">
          Showing {filteredTickets.length} of {tickets.length} tickets
        </div>
      )}
    </div>
  );
}
