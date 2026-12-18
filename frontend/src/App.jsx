import { useEffect, useState } from "react";
import { CircleCheck, LoaderCircle, LogOut } from "lucide-react";

import AuthProvider from "./auth/AuthProvider";
import { useAuth } from "./auth/authContext";
import Sidebar from "./components/Sidebar";
import Dashboard from "./components/Dashboard/Dashboard";
import NewTicket from "./components/Tickets/NewTicket";
import TicketsList from "./components/Tickets/TicketsList";
import TicketDetail from "./components/Tickets/TicketDetail";
import Login from "./components/Login/Login";
import ConnectionBanner from "./components/ConnectionBanner";
import { useOfflineQueue } from "./offline/useOfflineQueue";
import { useOfflineSync } from "./offline/useOfflineSync";
import { registerServiceWorker } from "./pwa/registerServiceWorker";

const ROLE_LABELS = {
  admin: "Administrator",
  agent: "IT Agent",
  requester: "Requester",
};

function AppShell() {
  const { user, logout, isStaff } = useAuth();

  // Tickets written offline: send them whenever possible, and show how many are waiting
  useOfflineSync(user.employee_id);
  const queued = useOfflineQueue(user.employee_id);

  const [activeMenu, setActiveMenu] = useState(null);
  const [successTicket, setSuccessTicket] = useState(null);
  const [successWarning, setSuccessWarning] = useState("");
  const [selectedTicketId, setSelectedTicketId] = useState(null);

  // Staff land on the Dashboard; requesters land on their own tickets
  const home = isStaff ? "Dashboard" : "Tickets";
  const allowedMenus = isStaff
    ? ["Dashboard", "New Ticket", "Tickets", "Ticket Success"]
    : ["New Ticket", "Tickets", "Ticket Success"];
  const currentMenu = allowedMenus.includes(activeMenu) ? activeMenu : home;

  const titles = {
    Dashboard: "Dashboard",
    "New Ticket": "New Ticket",
    Tickets: isStaff ? "Tickets" : "My Tickets",
    "Ticket Success": "Ticket Submitted",
  };

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  function handleLogout() {
    if (
      queued.length > 0 &&
      !window.confirm(
        `You have ${queued.length} ticket(s) waiting to be sent. They stay on this device and are sent the next time you sign in. Sign out anyway?`,
      )
    ) {
      return;
    }

    logout();
  }

  function changeMenu(menu) {
    setActiveMenu(menu);
    setSelectedTicketId(null);
  }

  return (
    <div className="flex min-h-screen bg-slate-100">
      <Sidebar
        activeMenu={currentMenu}
        onMenuChange={changeMenu}
        isStaff={isStaff}
      />

      <main className="min-w-0 flex-1">
        <ConnectionBanner />

        {/* Header */}
        <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8">
          <div>
            <h1 className="text-lg font-semibold text-slate-800">
              {titles[currentMenu]}
            </h1>
            <p className="hidden text-sm text-slate-500 sm:block">
              HelpDesk Pro
            </p>
          </div>

          <div className="flex items-center gap-3">
            {queued.length > 0 && (
              <span className="hidden rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800 sm:inline">
                {queued.length} waiting to send
              </span>
            )}

            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 font-semibold text-blue-700">
                {initials}
              </div>

              <div className="hidden sm:block">
                <p className="text-sm font-medium text-slate-700">{user.name}</p>
                <p className="text-xs text-slate-400">{ROLE_LABELS[user.role]}</p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              title="Sign out"
              className="rounded-lg border border-slate-200 p-2.5 text-slate-500 hover:bg-slate-50"
            >
              <LogOut size={19} />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <div className="p-5 sm:p-8">
          {currentMenu === "Dashboard" && (
            <Dashboard
              onViewTickets={() => changeMenu("Tickets")}
              onOpenTicket={(ticketId) => {
                setSelectedTicketId(ticketId);
                setActiveMenu("Tickets");
              }}
            />
          )}

          {currentMenu === "New Ticket" && (
            <NewTicket
              onCancel={() => changeMenu(home)}
              onSuccess={(ticket, warning) => {
                setSuccessTicket(ticket);
                setSuccessWarning(warning || "");
                setActiveMenu("Ticket Success");
              }}
            />
          )}

          {currentMenu === "Tickets" && !selectedTicketId && (
            <TicketsList onView={(ticketId) => setSelectedTicketId(ticketId)} />
          )}

          {currentMenu === "Tickets" && selectedTicketId && (
            <TicketDetail
              ticketId={selectedTicketId}
              onBack={() => setSelectedTicketId(null)}
            />
          )}

          {currentMenu === "Ticket Success" && successTicket && (
            <div className="mx-auto max-w-xl rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CircleCheck size={32} />
              </div>

              <h2 className="mt-4 text-2xl font-bold text-slate-800">
                {successTicket.queued
                  ? "Saved on this device"
                  : "Ticket Submitted Successfully"}
              </h2>

              <p className="mt-2 text-sm text-slate-500">
                {successTicket.queued
                  ? "The server cannot be reached right now. Your ticket is stored safely on this device and is sent automatically when the connection is back."
                  : "Your IT support request has been recorded."}
              </p>

              {!successTicket.queued && (
              <div className="mt-6 rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Ticket Number</p>

                <p className="mt-1 text-xl font-bold text-blue-600">
                  {successTicket.ticket_no}
                </p>

                <p className="mt-3 text-sm text-slate-600">
                  Status: {successTicket.status}
                </p>
              </div>
              )}

              {successWarning && (
                <div className="mt-4 rounded-lg bg-amber-50 p-3 text-left text-sm text-amber-800">
                  {successWarning}
                </div>
              )}

              <button
                onClick={() => {
                  setSuccessTicket(null);
                  changeMenu("New Ticket");
                }}
                className="mt-6 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
              >
                Create Another Ticket
              </button>

              <button
                onClick={() => {
                  setSuccessTicket(null);
                  changeMenu(home);
                }}
                className="mt-3 block w-full text-sm text-slate-500 hover:text-blue-600"
              >
                {isStaff ? "Back to Dashboard" : "View My Tickets"}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Gate() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-3 text-slate-500">
        <LoaderCircle className="animate-spin" size={22} />
        Loading...
      </div>
    );
  }

  if (!user) return <Login />;

  // key = remount (fresh page state) whenever a different person signs in
  return <AppShell key={user.employee_id} />;
}

export default function App() {
  // Lets the app open without a connection (production build only)
  useEffect(() => {
    registerServiceWorker();
  }, []);

  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
