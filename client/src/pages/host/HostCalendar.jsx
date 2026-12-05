import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Lock, Unlock, Tag, RotateCcw, Building2 } from "lucide-react";
import { api } from "../../api.js";
import { addDaysISO, dayLabel, money, plural, todayISO } from "../../lib.js";
import { useToast } from "../../toast.jsx";
import { EmptyState, ErrorBox, PageLoader, Spinner } from "../../components/ui.jsx";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const monthKey = iso => `${iso.slice(0, 7)}-01`;
const shiftMonth = (iso, n) => {
    const d = new Date(iso);
    d.setUTCMonth(d.getUTCMonth() + n, 1);
    return d.toISOString().slice(0, 10);
};

// Picks the first listing when none is in the URL.
export function CalendarIndex() {
    const [places, setPlaces] = useState(null);
    useEffect(() => {
        api("/user-places").then(setPlaces).catch(() => setPlaces([]));
    }, []);
    if (!places) return <PageLoader />;
    if (!places.length) {
        return (
            <EmptyState icon={Building2} title="No listings yet" action={<Link to="/hosting/listings/new" className="btn-primary">List your place</Link>}>
                Your calendar appears once you have a listing.
            </EmptyState>
        );
    }
    return <Navigate to={`/hosting/calendar/${places[0]._id}`} replace />;
}

export default function HostCalendar() {
    const { id } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const today = todayISO();
    const [places, setPlaces] = useState([]);
    const [month, setMonth] = useState(monthKey(today));
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [sel, setSel] = useState({ start: null, end: null });
    const [price, setPrice] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        api("/user-places").then(setPlaces).catch(() => {});
    }, []);

    const load = useCallback(() => {
        api(`/places/${id}/calendar?from=${month}&months=1`)
            .then(d => {
                setData(d);
                setError("");
            })
            .catch(err => setError(err.message));
    }, [id, month]);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => setSel({ start: null, end: null }), [id]);

    const byDay = useMemo(() => {
        if (!data) return {};
        const map = {};
        data.rates.forEach(r => (map[r.date] = { price: r.price }));
        data.days.forEach(d => Object.assign((map[d.date] ||= {}), { custom: d.price, blocked: d.blocked }));
        data.bookings.forEach(b => {
            for (let d = b.checkIn; d < b.checkOut; d = addDaysISO(d, 1)) {
                if (map[d]) map[d].booking = { ...b, first: d === b.checkIn };
            }
        });
        return map;
    }, [data]);

    if (error && !data) return <ErrorBox>{error}</ErrorBox>;
    if (!data) return <PageLoader />;

    const lead = new Date(month).getUTCDay();
    const days = [];
    for (let d = month; d.slice(0, 7) === month.slice(0, 7); d = addDaysISO(d, 1)) days.push(d);
    const [lo, hi] = sel.start && sel.end ? [sel.start, sel.end].sort() : [sel.start, sel.start];
    const inSel = d => lo && d >= lo && d <= hi;
    const selDays = lo ? Math.round((new Date(hi) - new Date(lo)) / 86400000) + 1 : 0;
    const selHasBooking = lo && days.some(d => inSel(d) && byDay[d]?.booking);

    const click = d => {
        if (d < today) return;
        if (!sel.start || sel.end) setSel({ start: d, end: null });
        else setSel({ start: sel.start, end: d });
    };

    const apply = async body => {
        setBusy(true);
        try {
            await api(`/places/${id}/calendar`, { method: "PUT", body: { from: lo, to: hi, ...body } });
            toast(`Updated ${plural(selDays, "night")}`);
            setSel({ start: null, end: null });
            setPrice("");
            load();
        } catch (err) {
            toast(err.message, { tone: "error" });
        }
        setBusy(false);
    };

    const p = data.place;
    return (
        <div className="grid gap-8 xl:grid-cols-[1fr_320px]">
            <div>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <button onClick={() => setMonth(m => shiftMonth(m, -1))} disabled={month <= monthKey(today)} className="rounded-full border border-slate-300 p-2 hover:border-slate-900 disabled:opacity-30" aria-label="Previous month">
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <h1 className="w-48 text-center text-2xl">{new Date(month).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</h1>
                        <button onClick={() => setMonth(m => shiftMonth(m, 1))} className="rounded-full border border-slate-300 p-2 hover:border-slate-900" aria-label="Next month">
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                        <span className="sr-only">Listing</span>
                        <select className="input max-w-xs py-2" value={id} onChange={e => navigate(`/hosting/calendar/${e.target.value}`)}>
                            {places.map(pl => <option key={pl._id} value={pl._id}>{pl.title}</option>)}
                        </select>
                    </label>
                </div>

                <div className="grid grid-cols-7 overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 [gap:1px]">
                    {WEEKDAYS.map(w => <div key={w} className="bg-slate-50 py-2 text-center text-xs font-semibold text-slate-500">{w}</div>)}
                    {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} className="bg-white" />)}
                    {days.map(d => {
                        const info = byDay[d] || {};
                        const past = d < today;
                        const selected = inSel(d);
                        return (
                            <button
                                key={d}
                                onClick={() => click(d)}
                                disabled={past}
                                aria-pressed={selected}
                                aria-label={`${dayLabel(d, { weekday: "long" })}: ${past ? "past" : info.booking ? `booked by ${info.booking.name}` : info.blocked ? "blocked" : `open at ${money(info.price)}`}`}
                                className={`relative flex min-h-[84px] flex-col items-start p-2 text-left transition sm:min-h-[96px] ${
                                    selected ? "z-10 bg-slate-900 text-white" : past ? "cursor-not-allowed bg-slate-50 text-slate-300" : info.blocked ? "bg-[repeating-linear-gradient(135deg,#fff,#fff_6px,#f1f5f9_6px,#f1f5f9_12px)] hover:ring-2 hover:ring-inset hover:ring-slate-900" : "bg-white hover:ring-2 hover:ring-inset hover:ring-slate-900"
                                }`}
                            >
                                <span className={`text-sm font-semibold ${d === today && !selected ? "flex h-6 w-6 items-center justify-center rounded-full bg-brand-500 text-white" : ""}`}>{Number(d.slice(8))}</span>
                                {!past && !info.booking && (
                                    <span className={`mt-auto text-xs ${selected ? "text-white/80" : info.blocked ? "text-slate-400 line-through" : info.custom ? "font-semibold text-brand-600" : "text-slate-500"}`}>
                                        {money(info.price)}
                                    </span>
                                )}
                                {info.booking && (
                                    <span className={`mt-auto w-full truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${selected ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-900"}`}>
                                        {info.booking.first || new Date(d).getUTCDay() === 0 || d.endsWith("-01") ? info.booking.name : " "}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                    {Array.from({ length: (7 - ((lead + days.length) % 7)) % 7 }, (_, i) => <div key={`y${i}`} className="bg-white" />)}
                </div>
                <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                    <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-100" /> Booked</span>
                    <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-slate-200 bg-[repeating-linear-gradient(135deg,#fff,#fff_2px,#e2e8f0_2px,#e2e8f0_4px)]" /> Blocked</span>
                    <span className="flex items-center gap-1.5"><span className="font-semibold text-brand-600">₹</span> Custom price</span>
                    <span>Click a night, then another to select a range.</span>
                </p>
            </div>

            <aside className="space-y-4 xl:sticky xl:top-28 xl:self-start">
                <div className="card p-5">
                    <p className="text-sm text-slate-500">{p.title}</p>
                    <p className="mt-1 text-sm">
                        Base <b>{money(p.price)}</b>{p.weekendPrice ? <> · Fri/Sat <b>{money(p.weekendPrice)}</b></> : null}
                        {p.cleaningFee ? <> · Cleaning <b>{money(p.cleaningFee)}</b></> : null}
                    </p>
                    <Link to={`/hosting/listings/${p._id}`} className="mt-1 inline-block text-sm font-semibold underline">Edit default prices</Link>
                </div>

                <div className="card p-5">
                    {!lo ? (
                        <p className="text-sm text-slate-500">Select one or more nights on the calendar to block them or set a special price.</p>
                    ) : (
                        <div className="space-y-4">
                            <div>
                                <p className="text-lg font-semibold">{plural(selDays, "night")} selected</p>
                                <p className="text-sm text-slate-500">{dayLabel(lo)}{hi !== lo ? ` – ${dayLabel(hi)}` : ""}</p>
                            </div>
                            {selHasBooking && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">Some of these nights are booked. Booked nights can’t be blocked, and price changes only affect new bookings.</p>}
                            <div className="grid grid-cols-2 gap-2">
                                <button className="btn-secondary px-3" disabled={busy || selHasBooking} onClick={() => apply({ blocked: true })}><Lock className="h-4 w-4" /> Block</button>
                                <button className="btn-secondary px-3" disabled={busy} onClick={() => apply({ blocked: false })}><Unlock className="h-4 w-4" /> Open</button>
                            </div>
                            <form
                                onSubmit={e => {
                                    e.preventDefault();
                                    apply({ price: Number(price) });
                                }}
                                className="space-y-2 border-t border-slate-100 pt-4"
                            >
                                <label className="block">
                                    <span className="label flex items-center gap-1.5"><Tag className="h-4 w-4" /> Nightly price (₹)</span>
                                    <input className="input" type="number" min="1" required value={price} onChange={e => setPrice(e.target.value)} placeholder={String(p.price)} />
                                </label>
                                <button className="btn-primary w-full" disabled={busy || !(Number(price) >= 1)}>{busy ? <Spinner /> : "Set price"}</button>
                                <button type="button" className="btn-ghost w-full" disabled={busy} onClick={() => apply({ price: null })}><RotateCcw className="h-4 w-4" /> Reset to default price</button>
                            </form>
                            <button className="w-full text-center text-sm text-slate-500 underline" onClick={() => setSel({ start: null, end: null })}>Clear selection</button>
                        </div>
                    )}
                </div>

                {data.bookings.length > 0 && (
                    <div className="card p-5">
                        <h2 className="mb-3 text-base">Stays this month</h2>
                        <ul className="space-y-2 text-sm">
                            {data.bookings.map(b => (
                                <li key={b._id} className="flex justify-between gap-2">
                                    <Link to={`/account/inbox/${b._id}`} className="truncate font-medium hover:underline">{b.name}</Link>
                                    <span className="flex-none text-slate-500">{dayLabel(b.checkIn)} – {dayLabel(b.checkOut)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </aside>
        </div>
    );
}
