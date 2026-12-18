import { useEffect, useState } from "react";
import { listQueued } from "./queue";

// The tickets of this user that are waiting to be sent (updates by itself)
export function useOfflineQueue(userId) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const rows = await listQueued(userId);
        if (!ignore) setItems(rows);
      } catch {
        if (!ignore) setItems([]);
      }
    }

    load();
    window.addEventListener("offline-queue:changed", load);

    return () => {
      ignore = true;
      window.removeEventListener("offline-queue:changed", load);
    };
  }, [userId]);

  return items;
}
