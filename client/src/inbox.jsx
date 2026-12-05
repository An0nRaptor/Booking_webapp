import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "./api.js";
import { useAuth } from "./auth.jsx";

const UnreadContext = createContext({ unread: 0, refresh: () => {} });

const POLL_MS = 30000;

// Unread message count for the header badge. Netlify Functions can't hold
// a socket open, so it polls, and only while the tab is visible.
export function UnreadProvider({ children }) {
    const { user } = useAuth();
    const [unread, setUnread] = useState(0);

    const refresh = useCallback(() => {
        if (!user) return;
        api("/inbox/unread")
            .then(d => setUnread(d.count))
            .catch(() => {});
    }, [user]);

    useEffect(() => {
        if (!user) {
            setUnread(0);
            return;
        }
        refresh();
        const tick = () => document.visibilityState === "visible" && refresh();
        const timer = setInterval(tick, POLL_MS);
        document.addEventListener("visibilitychange", tick);
        return () => {
            clearInterval(timer);
            document.removeEventListener("visibilitychange", tick);
        };
    }, [user, refresh]);

    const value = useMemo(() => ({ unread, refresh }), [unread, refresh]);
    return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useUnread = () => useContext(UnreadContext);
