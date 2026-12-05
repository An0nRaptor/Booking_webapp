import { useEffect, useId, useRef } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { AlertCircle, Loader2, Star, X } from "lucide-react";
import { useAuth } from "../auth.jsx";
import { thumb as thumbUrl } from "../lib.js";

export function Spinner({ className = "h-5 w-5" }) {
    return <Loader2 className={`animate-spin ${className}`} aria-hidden="true" />;
}

export function PageLoader() {
    return (
        <div className="flex min-h-[50vh] items-center justify-center text-slate-400" role="status">
            <Spinner className="h-7 w-7" />
            <span className="sr-only">Loading…</span>
        </div>
    );
}

export function ErrorBox({ children, className = "" }) {
    if (!children) return null;
    return (
        <p role="alert" className={`flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ${className}`}>
            <AlertCircle className="mt-0.5 h-4 w-4 flex-none" />
            <span>{children}</span>
        </p>
    );
}

export function EmptyState({ icon: Icon, title, children, action }) {
    return (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 px-6 py-14 text-center">
            {Icon && (
                <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-500">
                    <Icon className="h-6 w-6" />
                </span>
            )}
            <h3 className="text-lg">{title}</h3>
            {children && <p className="mt-1 max-w-sm text-sm text-slate-500">{children}</p>}
            {action && <div className="mt-6">{action}</div>}
        </div>
    );
}

// Sends logged-out visitors to /login and brings them back afterwards.
export function RequireAuth({ children }) {
    const { user, ready } = useAuth();
    const location = useLocation();
    if (!ready) return <PageLoader />;
    if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
    return children;
}

// `thumb` loads the card-size copy; `priority` is for the first visible image.
export function PlacePhoto({ src, alt, className = "", thumb = false, priority = false }) {
    if (!src) {
        return (
            <div className={`flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-sm text-slate-400 ${className}`}>
                No photo yet
            </div>
        );
    }
    return (
        <img
            src={thumb ? thumbUrl(src) : src}
            alt={alt}
            loading={priority ? "eager" : "lazy"}
            // React 18 only passes the lowercase attribute through.
            // eslint-disable-next-line react/no-unknown-property
            fetchpriority={priority ? "high" : undefined}
            decoding="async"
            className={`bg-slate-100 object-cover ${className}`}
        />
    );
}

export function Avatar({ name = "?", className = "h-10 w-10 text-base" }) {
    // A stable colour per name, from the brand-friendly part of the wheel.
    const hues = ["bg-slate-800", "bg-rose-700", "bg-teal-700", "bg-indigo-700", "bg-amber-700", "bg-emerald-700"];
    const hue = hues[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % hues.length];
    return (
        <span className={`flex flex-none items-center justify-center rounded-full font-semibold text-white ${hue} ${className}`} aria-hidden="true">
            {name.charAt(0).toUpperCase()}
        </span>
    );
}

export function RatingBadge({ rating, className = "" }) {
    if (!rating?.count) {
        return <span className={`text-sm font-medium text-slate-700 ${className}`}>New</span>;
    }
    return (
        <span className={`inline-flex items-center gap-1 text-sm ${className}`}>
            <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span className="font-medium">{rating.avg.toFixed(2)}</span>
            <span className="text-slate-500">({rating.count})</span>
            <span className="sr-only">out of 5 stars from {rating.count} reviews</span>
        </span>
    );
}

// Accessible dialog: focus moves in, Escape and the backdrop close it, and
// focus returns to whatever opened it.
export function Modal({ open, onClose, title, children, footer, size = "max-w-lg" }) {
    const ref = useRef(null);
    const titleId = useId();
    // Parents pass inline handlers; a ref keeps the effect from re-running.
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    useEffect(() => {
        if (!open) return;
        const onClose = () => closeRef.current();
        const opener = document.activeElement;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const first = ref.current?.querySelector("[autofocus], input, button, select, textarea, a[href]");
        (first || ref.current)?.focus();
        const onKey = e => {
            if (e.key === "Escape") onClose();
            if (e.key !== "Tab" || !ref.current) return;
            const items = [...ref.current.querySelectorAll("a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])")];
            if (!items.length) return;
            const [firstEl, lastEl] = [items[0], items[items.length - 1]];
            if (e.shiftKey && document.activeElement === firstEl) {
                e.preventDefault();
                lastEl.focus();
            } else if (!e.shiftKey && document.activeElement === lastEl) {
                e.preventDefault();
                firstEl.focus();
            }
        };
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = prevOverflow;
            opener?.focus?.();
        };
    }, [open]);

    if (!open) return null;
    return (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onMouseDown={e => e.target === e.currentTarget && onClose()}>
            <div
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                className={`animate-sheet flex max-h-[92vh] w-full ${size} flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl outline-none sm:rounded-3xl`}
            >
                <div className="relative flex items-center justify-center border-b border-slate-200 px-14 py-4">
                    <button onClick={onClose} className="absolute left-4 rounded-full p-2 hover:bg-slate-100" aria-label="Close">
                        <X className="h-4 w-4" />
                    </button>
                    <h2 id={titleId} className="text-base">{title}</h2>
                </div>
                <div className="overflow-y-auto p-6">{children}</div>
                {footer && <div className="border-t border-slate-200 px-6 py-4">{footer}</div>}
            </div>
        </div>
    );
}

export function Tabs({ value, onChange, options, label }) {
    return (
        <div role="tablist" aria-label={label} className="inline-flex rounded-full bg-slate-100 p-1">
            {options.map(o => (
                <button
                    key={o.value}
                    role="tab"
                    aria-selected={value === o.value}
                    onClick={() => onChange(o.value)}
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${value === o.value ? "bg-white text-slate-900 shadow" : "text-slate-600 hover:text-slate-900"}`}
                >
                    {o.label}
                    {o.count !== undefined && <span className="ml-1.5 text-slate-400">{o.count}</span>}
                </button>
            ))}
        </div>
    );
}

export function Pagination({ page, pages, onChange }) {
    if (pages <= 1) return null;
    const nums = Array.from({ length: pages }, (_, i) => i + 1).filter(n => n === 1 || n === pages || Math.abs(n - page) <= 1);
    return (
        <nav className="mt-10 flex items-center justify-center gap-1" aria-label="Pages">
            <button className="btn-ghost rounded-full" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
            {nums.map((n, i) => (
                <span key={n} className="flex items-center">
                    {i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
                    <button
                        onClick={() => onChange(n)}
                        aria-current={n === page ? "page" : undefined}
                        className={`h-9 w-9 rounded-full text-sm font-semibold transition ${n === page ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}
                    >
                        {n}
                    </button>
                </span>
            ))}
            <button className="btn-ghost rounded-full" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
        </nav>
    );
}
