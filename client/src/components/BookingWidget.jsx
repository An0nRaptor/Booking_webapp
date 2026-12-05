import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { dayLabel, money, nightPrice, plural, quote } from "../lib.js";
import RangeCalendar, { Popover } from "./DateRangePicker.jsx";
import { ErrorBox, RatingBadge, Spinner } from "./ui.jsx";

// Booked ranges + blocked nights → a lookup of nights that can't be booked.
function unavailableNights(avail) {
    const set = new Set(avail?.blocked || []);
    for (const b of avail?.booked || []) {
        for (let d = new Date(b.checkIn); d < new Date(b.checkOut); d.setUTCDate(d.getUTCDate() + 1)) {
            set.add(d.toISOString().slice(0, 10));
        }
    }
    return set;
}

export default function BookingWidget({ place, dates, onDatesChange }) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [avail, setAvail] = useState(null);
    const [open, setOpen] = useState(false);
    const [guests, setGuests] = useState(1);
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const { start: checkIn, end: checkOut } = dates;

    useEffect(() => {
        if (user) setName(n => n || user.name);
    }, [user]);

    useEffect(() => {
        api(`/places/${place._id}/availability`).then(setAvail).catch(() => setAvail({ booked: [], blocked: [], prices: {}, price: place.price }));
    }, [place._id, place.price]);

    const taken = useMemo(() => unavailableNights(avail), [avail]);
    const isNightBlocked = useCallback(d => taken.has(d), [taken]);
    const rules = useMemo(
        () => avail || { price: place.price, weekendPrice: place.weekendPrice, cleaningFee: place.cleaningFee },
        [avail, place.price, place.weekendPrice, place.cleaningFee]
    );
    const priceFor = useCallback(d => nightPrice(rules, d), [rules]);
    const q = checkIn && checkOut ? quote(rules, checkIn, checkOut) : null;
    const nights = q?.nights.length || 0;
    const varies = q && new Set(q.nights.map(n => n.price)).size > 1;
    const isOwner = user && String(place.owner?._id || place.owner) === String(user.id);

    const submit = async e => {
        e.preventDefault();
        if (!user) {
            navigate("/login", { state: { from: location.pathname } });
            return;
        }
        if (!nights) {
            setOpen(true);
            return;
        }
        setError("");
        setSaving(true);
        try {
            const booking = await api("/bookings", {
                method: "POST",
                body: { place: place._id, checkIn, checkOut, numberOfGuests: guests, name, phone }
            });
            navigate(`/account/trips/${booking._id}`, { state: { justBooked: true } });
        } catch (err) {
            setError(err.message);
            setSaving(false);
            // Someone may have just booked these nights: refresh the calendar.
            api(`/places/${place._id}/availability`).then(setAvail).catch(() => {});
        }
    };

    const field = "block px-3 py-2.5 text-left";
    const fieldLabel = "block text-[10px] font-bold uppercase tracking-wide text-slate-700";

    return (
        <div className="card p-6 shadow-xl shadow-slate-200/60">
            <div className="flex items-baseline justify-between gap-3">
                <p className="text-xl">
                    {q ? (
                        <>
                            <span className="font-semibold">{money(Math.round(q.nightsTotal / nights))}</span> <span className="text-base text-slate-600">night{varies ? " avg." : ""}</span>
                        </>
                    ) : (
                        <>
                            <span className="font-semibold">{money(place.price)}</span> <span className="text-base text-slate-600">night</span>
                        </>
                    )}
                </p>
                <a href="#reviews"><RatingBadge rating={place.rating} /></a>
            </div>

            {isOwner ? (
                <div className="mt-5 space-y-2 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                    <p>This is your listing.</p>
                    <p className="flex gap-4">
                        <Link to={`/hosting/listings/${place._id}`} className="font-semibold text-slate-900 underline">Edit listing</Link>
                        <Link to={`/hosting/calendar/${place._id}`} className="font-semibold text-slate-900 underline">Open calendar</Link>
                    </p>
                </div>
            ) : (
                <form onSubmit={submit} className="mt-5">
                    <div className="relative">
                        <div className="overflow-hidden rounded-xl border border-slate-400">
                            <button type="button" onClick={() => setOpen(o => !o)} className="grid w-full grid-cols-2 divide-x divide-slate-400" aria-expanded={open}>
                                <span className={field}>
                                    <span className={fieldLabel}>Check-in</span>
                                    <span className={`text-sm ${checkIn ? "" : "text-slate-500"}`}>{checkIn ? dayLabel(checkIn, { year: "numeric" }) : "Add date"}</span>
                                </span>
                                <span className={field}>
                                    <span className={fieldLabel}>Checkout</span>
                                    <span className={`text-sm ${checkOut ? "" : "text-slate-500"}`}>{checkOut ? dayLabel(checkOut, { year: "numeric" }) : "Add date"}</span>
                                </span>
                            </button>
                            <label className={`${field} border-t border-slate-400`}>
                                <span className={fieldLabel}>Guests</span>
                                <select value={guests} onChange={e => setGuests(Number(e.target.value))} className="w-full bg-transparent text-sm outline-none">
                                    {Array.from({ length: place.maxGuests }, (_, i) => i + 1).map(n => (
                                        <option key={n} value={n}>{plural(n, "guest")}</option>
                                    ))}
                                </select>
                            </label>
                        </div>
                        <Popover open={open} onClose={() => setOpen(false)} className="right-0 top-0 w-[min(680px,calc(100vw-2rem))] lg:-right-4 lg:-top-4">
                            <div className="mb-4">
                                <p className="text-lg font-semibold">{nights ? plural(nights, "night") : checkIn ? "Select checkout date" : "Select check-in date"}</p>
                                <p className="text-sm text-slate-500">
                                    {nights ? `${dayLabel(checkIn, { year: "numeric" })} – ${dayLabel(checkOut, { year: "numeric" })}` : "Prices shown are per night. Crossed-out nights are taken."}
                                </p>
                            </div>
                            {avail ? (
                                <RangeCalendar
                                    start={checkIn}
                                    end={checkOut}
                                    isNightBlocked={isNightBlocked}
                                    priceFor={priceFor}
                                    onChange={d => {
                                        onDatesChange(d);
                                        if (d.end) setOpen(false);
                                    }}
                                />
                            ) : (
                                <div className="flex h-72 items-center justify-center"><Spinner /></div>
                            )}
                            <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-4">
                                <button type="button" className="btn-ghost underline" onClick={() => onDatesChange({ start: null, end: null })}>Clear dates</button>
                                <button type="button" className="btn bg-slate-900 px-4 py-2 text-white" onClick={() => setOpen(false)}>Close</button>
                            </div>
                        </Popover>
                    </div>

                    {nights > 0 && user && (
                        <div className="mt-4 space-y-3">
                            <label className="block">
                                <span className="label">Full name</span>
                                <input className="input" required value={name} onChange={e => setName(e.target.value)} autoComplete="name" />
                            </label>
                            <label className="block">
                                <span className="label">Phone number</span>
                                <input className="input" required type="tel" value={phone} onChange={e => setPhone(e.target.value)} autoComplete="tel" />
                            </label>
                        </div>
                    )}

                    <ErrorBox className="mt-4">{error}</ErrorBox>

                    <button type="submit" disabled={saving} className="btn-primary mt-4 w-full py-3.5 text-base">
                        {saving ? <Spinner /> : !user ? "Log in to reserve" : nights ? "Reserve" : "Check availability"}
                    </button>

                    {q ? (
                        <div className="mt-5 space-y-2 text-[15px]">
                            <p className="text-center text-sm text-slate-500">You won’t be charged. This is a demo.</p>
                            <details className="group">
                                <summary className="flex cursor-pointer list-none justify-between text-slate-600">
                                    <span className="underline">
                                        {varies ? `${plural(nights, "night")} (rates vary)` : `${money(q.nights[0].price)} × ${plural(nights, "night")}`}
                                    </span>
                                    <span>{money(q.nightsTotal)}</span>
                                </summary>
                                <ul className="mt-2 space-y-1 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                                    {q.nights.map(n => (
                                        <li key={n.date} className="flex justify-between">
                                            <span>{dayLabel(n.date, { weekday: "short" })}</span>
                                            <span>{money(n.price)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </details>
                            {q.cleaningFee > 0 && (
                                <p className="flex justify-between text-slate-600">
                                    <span>Cleaning fee</span>
                                    <span>{money(q.cleaningFee)}</span>
                                </p>
                            )}
                            <p className="flex justify-between border-t border-slate-200 pt-3 font-semibold">
                                <span>Total</span>
                                <span>{money(q.total)}</span>
                            </p>
                        </div>
                    ) : (
                        <p className="mt-3 text-center text-sm text-slate-500">
                            {place.weekendPrice ? `${money(place.weekendPrice)} on Fri & Sat nights. ` : ""}
                            {place.cleaningFee ? `${money(place.cleaningFee)} cleaning fee.` : ""}
                        </p>
                    )}
                </form>
            )}
        </div>
    );
}
