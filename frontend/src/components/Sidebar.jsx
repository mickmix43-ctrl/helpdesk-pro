import { LayoutDashboard, Ticket, PlusCircle, Monitor, Headset } from "lucide-react";

export default function Sidebar({ activeMenu, onMenuChange, isStaff }) {
  const menuItems = [
    { name: "Dashboard", label: "Dashboard", icon: LayoutDashboard, staffOnly: true },
    { name: "New Ticket", label: "New Ticket", icon: PlusCircle },
    { name: "Tickets", label: isStaff ? "Tickets" : "My Tickets", icon: Ticket },
  ].filter((item) => isStaff || !item.staffOnly);

  return (
    <aside className="flex w-64 shrink-0 flex-col bg-slate-900 text-white">
      <div className="flex h-20 items-center gap-3 border-b border-slate-700 px-6">
        <div className="rounded-xl bg-blue-600 p-2">
          <Headset size={22} />
        </div>

        <div>
          <h1 className="font-bold">HelpDesk Pro</h1>
          <p className="text-xs text-slate-400">Support Center</p>
        </div>
      </div>

      <div className="px-4 pt-6">
        <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Menu
        </p>

        <nav className="space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const active = activeMenu === item.name;

            return (
              <button
                key={item.name}
                onClick={() => onMenuChange(item.name)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm transition ${
                  active
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon size={19} />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto p-4">
        <div className="rounded-xl bg-slate-800 p-4">
          <Monitor size={22} className="mb-2 text-blue-400" />
          <p className="text-sm font-medium">IT Support</p>
          <p className="mt-1 text-xs text-slate-400">
            Need technical assistance? Create a ticket and the team will help.
          </p>
        </div>

        <div className="mt-3 border-t border-slate-700 pt-4 text-xs text-slate-500">
          HelpDesk Pro v1.0
        </div>
      </div>
    </aside>
  );
}
