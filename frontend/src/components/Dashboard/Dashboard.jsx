import { useEffect, useMemo, useState } from "react";
import {
  Ticket,
  Clock3,
  CircleAlert,
  CircleCheck,
  Plus,
  CalendarDays,
  LoaderCircle,
} from "lucide-react";

import StatCard from "../StatCard";
import TicketTable from "../Tickets/TicketTable";
import { api } from "../../api";

// Statuses that mean "finished" (not counted as urgent work)
const FINISHED_STATUSES = ["Resolved", "Closed", "Cancelled"];

export default function Dashboard({ onViewTickets, onOpenTicket }) {
  const [tickets, setTickets] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  // Load tickets from the backend (same data as the Tickets page)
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
          setError("Unable to load dashboard data. Please check Backend.");
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadTickets();

    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  // Reload quietly every 30 seconds and when the user returns to this window or tab
  useEffect(() => {
    function autoRefresh() {
      if (document.visibilityState === "visible") {
        setReloadKey((prev) => prev + 1);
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

  function handleRetry() {
    setLoading(true);
    setReloadKey((prev) => prev + 1);
  }

  const countStatus = (status) =>
    tickets.filter((t) => t.status === status).length;

  const urgentActive = tickets.filter(
    (t) => t.priority === "Urgent" && !FINISHED_STATUSES.includes(t.status),
  ).length;

  const stats = [
    {
      title: "Open Tickets",
      value: countStatus("Open"),
      icon: Ticket,
      color: "bg-blue-50 text-blue-600",
      subtitle: "Waiting for IT support",
    },
    {
      title: "In Progress",
      value: countStatus("In Progress"),
      icon: Clock3,
      color: "bg-amber-50 text-amber-600",
      subtitle: "Currently being handled",
    },
    {
      title: "Pending",
      value: countStatus("Pending"),
      icon: CircleAlert,
      color: "bg-purple-50 text-purple-600",
      subtitle: "Waiting for further action",
    },
    {
      title: "Resolved",
      value: countStatus("Resolved"),
      icon: CircleCheck,
      color: "bg-emerald-50 text-emerald-600",
      subtitle: "Successfully resolved",
    },
  ];

  // Latest 10 tickets (the API already sorts newest first) + search
  const recentTickets = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    return tickets
      .filter(
        (ticket) =>
          ticket.ticket_no?.toLowerCase().includes(keyword) ||
          ticket.requester_name?.toLowerCase().includes(keyword) ||
          ticket.department_name?.toLowerCase().includes(keyword) ||
          ticket.category?.toLowerCase().includes(keyword) ||
          ticket.status?.toLowerCase().includes(keyword) ||
          ticket.issue_request?.toLowerCase().includes(keyword),
      )
      .slice(0, 10);
  }, [tickets, search]);

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-slate-500">
        <LoaderCircle className="animate-spin" size={22} />
        Loading dashboard...
      </div>
    );
  }

  if (error && tickets.length === 0) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
        <p className="text-red-600">{error}</p>

        <button
          onClick={handleRetry}
          className="mt-4 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">IT Dashboard</h2>
          <p className="mt-1 text-sm text-slate-500">
            Overview of IT support requests
          </p>
        </div>

        <button
          onClick={onViewTickets}
          className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus size={18} />
          View Tickets
        </button>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-700">
          Unable to refresh. Showing the last loaded data.
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <StatCard key={stat.title} {...stat} />
        ))}
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="flex items-center gap-2 text-slate-500">
            <CalendarDays size={18} />
            <span className="text-sm">Today</span>
          </div>

          <h3 className="mt-3 text-2xl font-bold text-slate-800">
            IT Support Overview
          </h3>

          <p className="mt-2 text-sm text-slate-500">
            Review tickets, prioritize issues, and manage daily IT support
            activities.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-md bg-blue-50 px-3 py-1.5 text-xs text-blue-700">
              {tickets.length} Total Tickets
            </span>
            <span className="rounded-md bg-red-50 px-3 py-1.5 text-xs text-red-700">
              {urgentActive} Urgent (active)
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold text-slate-800">Quick Information</h3>

          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">IT Extension</span>
              <span className="font-medium text-slate-800">104</span>
            </div>

            <div className="flex justify-between">
              <span className="text-slate-500">System</span>
              <span className="font-medium text-emerald-600">Development</span>
            </div>

            <div className="flex justify-between">
              <span className="text-slate-500">Version</span>
              <span className="font-medium text-slate-800">1.0.0</span>
            </div>
          </div>
        </div>
      </div>

      <TicketTable
        tickets={recentTickets}
        search={search}
        onSearch={setSearch}
        onOpen={onOpenTicket}
      />
    </>
  );
}
