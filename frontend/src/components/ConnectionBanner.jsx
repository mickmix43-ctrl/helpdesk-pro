import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

// A bar across the top of the page while the device has no network connection
export default function ConnectionBanner() {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="status"
      className="flex items-center gap-2 bg-amber-100 px-5 py-2 text-sm text-amber-900 sm:px-8"
    >
      <WifiOff size={16} className="shrink-0" />
      You are offline. You can still create tickets: they are saved on this device and sent
      automatically when the connection is back.
    </div>
  );
}
