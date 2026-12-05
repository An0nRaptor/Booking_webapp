import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDaysISO, moneyShort, todayISO } from "../lib.js";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const monthStart = iso => `${iso.slice(0, 7)}-01`;
const addMonths = (iso, n) => {
    const d = new Date(iso);
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + n);
    return d.toISOString().slice(0, 10);
};
const monthTitle = iso => new Date(iso).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const longDay = iso => new Date(iso).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function monthDays(first) {
    const lead = new Date(first).getUTCDay();
    const days = Array.from({ length: lead }, () => null);
    for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDaysISO(d, 1)) days.push(d);
    return days;
}

/**
 * Two-month range calendar (one on small screens).
 * - isNightBlocked(iso): that night can't be booked. It can still be a
 *   checkout day, because the guest leaves that morning.
 * - priceFor(iso): optional, shows each night's price under the date.
 */
export default function RangeCalendar({ start, end, onChange, isNightBlocked = () => false, priceFor, minDate, maxNights = 60 }) {
    const today = minDate || todayISO();
    const [month, setMonth] = useState(monthStart(start || today));
    const [hover, setHover] = useState(null);
    const [focus, setFocus] = useState(start || today);
    const gridRef = useRef(null);

    // The first unavailable night after the chosen check-in caps the checkout.
    const limit = useMemo(() => {
        if (!start || end) return null;
        for (let d = start, n = 0; n <= maxNights; d = addDaysISO(d, 1), n++) {
            if (d !== start && isNightBlocked(d)) return d;
            if (n === maxNights) return d;
        }
        return null;
    }, [start, end, isNightBlocked, maxNights]);

    const choosingEnd = Boolean(start && !end);

    const state = d => {
        const past = d < today;
        const blocked = isNightBlocked(d);
        const canCheckout = choosingEnd && d > start && (!limit || d <= limit);
        const disabled = past || (choosingEnd ? d > start && !canCheckout : blocked) || (choosingEnd && d <= start && blocked);
        const rangeEnd = end || (choosingEnd && hover && hover > start && (!limit || hover <= limit) ? hover : null);
        return {
            disabled,
            blocked: blocked && !past,
            selected: d === start || d === end,
            inRange: Boolean(start && rangeEnd && d > start && d < rangeEnd),
            isStart: d === start && Boolean(rangeEnd),
            isEnd: d === rangeEnd
        };
    };

    const pick = d => {
        const s = state(d);
        if (s.disabled) return;
        if (!start || end || d <= start) onChange({ start: d, end: null });
        else onChange({ start, end: d });
    };

    // Keep the focused day visible and actually focused after arrow keys.
    useEffect(() => {
        const el = gridRef.current?.querySelector(`[data-day="${focus}"]`);
        if (el && gridRef.current.contains(document.activeElement)) el.focus();
    }, [focus, month]);

    const onKeyDown = e => {
        const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
        if (!(e.key in moves)) return;
        e.preventDefault();
        const next = addDaysISO(focus, moves[e.key]);
        if (next < today) return;
        setFocus(next);
        if (next < month) setMonth(monthStart(next));
        if (next >= addMonths(month, 2)) setMonth(addMonths(monthStart(next), -1));
    };

    const canPrev = month > monthStart(today);

    return (
        <div className="select-none" onMouseLeave={() => setHover(null)}>
            <div className="relative grid gap-8 md:grid-cols-2" ref={gridRef} onKeyDown={onKeyDown}>
                <button
                    type="button"
                    onClick={() => setMonth(m => addMonths(m, -1))}
                    disabled={!canPrev}
                    className="absolute left-0 top-0 rounded-full p-1.5 hover:bg-slate-100 disabled:opacity-30"
                    aria-label="Previous month"
                >
                    <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                    type="button"
                    onClick={() => setMonth(m => addMonths(m, 1))}
                    className="absolute right-0 top-0 rounded-full p-1.5 hover:bg-slate-100"
                    aria-label="Next month"
                >
                    <ChevronRight className="h-5 w-5" />
                </button>
                {[month, addMonths(month, 1)].map((m, k) => (
                    <div key={m} className={k === 1 ? "hidden md:block" : ""}>
                        <h3 className="mb-3 text-center text-[15px]">{monthTitle(m)}</h3>
                        <div className="grid grid-cols-7 text-center text-xs font-semibold text-slate-500">
                            {WEEKDAYS.map(w => <span key={w} className="py-1">{w}</span>)}
                        </div>
                        <div className="grid grid-cols-7" role="grid" aria-label={monthTitle(m)}>
                            {monthDays(m).map((d, i) => {
                                if (!d) return <span key={`x${i}`} />;
                                const s = state(d);
                                const price = priceFor && !s.disabled && !s.blocked ? priceFor(d) : null;
                                return (
                                    <div
                                        key={d}
                                        className={`relative ${s.inRange || s.isEnd ? "bg-slate-100" : ""} ${s.isStart ? "rounded-l-full bg-slate-100" : ""} ${s.isEnd ? "rounded-r-full" : ""}`}
                                    >
                                        <button
                                            type="button"
                                            data-day={d}
                                            tabIndex={d === focus ? 0 : -1}
                                            disabled={s.disabled}
                                            onClick={() => {
                                                setFocus(d);
                                                pick(d);
                                            }}
                                            onMouseEnter={() => setHover(d)}
                                            aria-pressed={s.selected}
                                            aria-label={`${longDay(d)}${s.blocked ? ", unavailable" : ""}${price ? `, ${price}` : ""}`}
                                            className={`mx-auto flex aspect-square w-full max-w-[46px] flex-col items-center justify-center rounded-full text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                                                s.selected || s.isEnd
                                                    ? "bg-slate-900 font-semibold text-white"
                                                    : s.disabled
                                                      ? `cursor-not-allowed text-slate-300 ${s.blocked ? "line-through" : ""}`
                                                      : "font-medium hover:ring-1 hover:ring-slate-900"
                                            }`}
                                        >
                                            <span>{Number(d.slice(8))}</span>
                                            {price && (
                                                <span className={`text-[9px] leading-none ${s.selected || s.isEnd ? "text-white/80" : "text-slate-500"}`}>
                                                    {moneyShort(price)}
                                                </span>
                                            )}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

// A floating panel under its trigger that closes on outside click or Escape.
export function Popover({ open, onClose, children, className = "" }) {
    const ref = useRef(null);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    useEffect(() => {
        if (!open) return;
        const away = e => !ref.current?.parentElement?.contains(e.target) && closeRef.current();
        const esc = e => e.key === "Escape" && closeRef.current();
        document.addEventListener("mousedown", away);
        document.addEventListener("keydown", esc);
        return () => {
            document.removeEventListener("mousedown", away);
            document.removeEventListener("keydown", esc);
        };
    }, [open]);
    if (!open) return null;
    return (
        <div ref={ref} className={`animate-pop absolute z-50 mt-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl ${className}`}>
            {children}
        </div>
    );
}
