import { useCallback, useEffect, useMemo, useState } from "react";
import { api, isNetworkError } from "../api";
import { AuthContext } from "./authContext";

// The last signed-in person is remembered on this device, so the app can still open
// (and tickets can still be written) when the server cannot be reached.
// The server checks the real session again as soon as a request gets through.
const CACHE_KEY = "helpdesk_last_user";

function readCachedUser() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY));
  } catch {
    return null;
  }
}

function writeCachedUser(user) {
  try {
    if (user) localStorage.setItem(CACHE_KEY, JSON.stringify(user));
    else localStorage.removeItem(CACHE_KEY);
  } catch {
    // storage is not available (private mode): nothing to remember
  }
}

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Who is signed in? (runs once when the page opens)
  useEffect(() => {
    let ignore = false;

    api("/api/auth/me")
      .then((result) => {
        writeCachedUser(result.data);
        if (!ignore) setUser(result.data);
      })
      .catch((error) => {
        if (isNetworkError(error)) {
          // The server cannot be reached right now: carry on as the remembered user
          if (!ignore) setUser(readCachedUser());
          return;
        }

        writeCachedUser(null);
        if (!ignore) setUser(null);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  // api.js announces this when the server says "please sign in"
  useEffect(() => {
    const handleExpired = () => {
      writeCachedUser(null);
      setUser(null);
    };

    window.addEventListener("auth:expired", handleExpired);

    return () => window.removeEventListener("auth:expired", handleExpired);
  }, []);

  const login = useCallback(async (email, password) => {
    const result = await api("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });

    writeCachedUser(result.data);
    setUser(result.data);
    return result.data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } finally {
      writeCachedUser(null);
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      isStaff: user?.role === "agent" || user?.role === "admin",
    }),
    [user, loading, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
