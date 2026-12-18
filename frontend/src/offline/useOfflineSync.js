import { useEffect } from "react";
import { syncQueue } from "./sync";

// Sends waiting tickets: when the page opens, when the connection comes back, and every 30 seconds
export function useOfflineSync(userId) {
  useEffect(() => {
    const run = () => {
      if (navigator.onLine) syncQueue(userId);
    };

    run();
    window.addEventListener("online", run);
    const timer = setInterval(run, 30000);

    return () => {
      window.removeEventListener("online", run);
      clearInterval(timer);
    };
  }, [userId]);
}
