import { createContext, useCallback, useContext, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, AlertCircle } from "lucide-react";

const ToastContext = createContext(() => {});

// toast("Saved to Goa trip", { link: { to, label }, tone: "error" })
export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const next = useRef(0);

    const toast = useCallback((text, opts = {}) => {
        const id = ++next.current;
        setToasts(list => [...list.slice(-2), { id, text, ...opts }]);
        setTimeout(() => setToasts(list => list.filter(t => t.id !== id)), opts.duration || 4000);
    }, []);

    return (
        <ToastContext.Provider value={toast}>
            {children}
            <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[100] flex flex-col items-center gap-2 px-4" aria-live="polite">
                {toasts.map(t => (
                    <div key={t.id} className="animate-sheet pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-2xl">
                        {t.tone === "error" ? <AlertCircle className="h-4 w-4 flex-none text-red-300" /> : <CheckCircle2 className="h-4 w-4 flex-none text-emerald-300" />}
                        <span>{t.text}</span>
                        {t.link && (
                            <Link to={t.link.to} className="ml-2 font-semibold underline underline-offset-2">
                                {t.link.label}
                            </Link>
                        )}
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
