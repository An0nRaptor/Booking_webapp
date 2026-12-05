import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useSearchParams } from "react-router-dom";
import { Search, Menu, CircleUserRound, LogOut, CalendarDays, Building2, User, Heart, MessageSquare, LayoutDashboard, Minus, Plus, CalendarRange } from "lucide-react";
import { useAuth } from "../auth.jsx";
import { useUnread } from "../inbox.jsx";
import { dayLabel } from "../lib.js";
import RangeCalendar, { Popover } from "./DateRangePicker.jsx";
import { Modal } from "./ui.jsx";

export function Logo() {
    return (
        <Link to="/" className="flex items-center gap-2 text-brand-500" aria-label="TravelNest home">
            <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
                <rect width="32" height="32" rx="8" fill="currentColor" />
                <path d="M16 7 6.5 15.2a1 1 0 0 0 1.3 1.5L9 15.7V24a1 1 0 0 0 1 1h4.5v-5.5h3V25H22a1 1 0 0 0 1-1v-8.3l1.2 1a1 1 0 0 0 1.3-1.5Z" fill="#fff" />
            </svg>
            <span className="hidden text-xl font-extrabold tracking-tight sm:inline">travelnest</span>
        </Link>
    );
}

export function GuestStepper({ value, onChange, max = 16 }) {
    const n = Number(value) || 0;
    const btn = "flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 text-slate-700 transition hover:border-slate-900 disabled:cursor-not-allowed disabled:opacity-30";
    return (
        <div className="flex items-center justify-between gap-6">
            <div>
                <p className="font-semibold">Guests</p>
                <p className="text-sm text-slate-500">Adults and children</p>
            </div>
            <div className="flex items-center gap-3">
                <button type="button" className={btn} onClick={() => onChange(n - 1 > 0 ? n - 1 : "")} disabled={n <= 0} aria-label="Fewer guests">
                    <Minus className="h-4 w-4" />
                </button>
                <span className="w-6 text-center tabular-nums" aria-live="polite">{n}</span>
                <button type="button" className={btn} onClick={() => onChange(Math.min(max, n + 1))} disabled={n >= max} aria-label="More guests">
                    <Plus className="h-4 w-4" />
                </button>
            </div>
        </div>
    );
}

const datesText = (checkIn, checkOut) =>
    checkIn ? `${dayLabel(checkIn)}${checkOut ? ` – ${dayLabel(checkOut)}` : ""}` : "";

function useSearchState() {
    const [params] = useSearchParams();
    const [q, setQ] = useState(params.get("q") || "");
    const [dates, setDates] = useState({ start: params.get("checkIn"), end: params.get("checkOut") });
    const [guests, setGuests] = useState(params.get("guests") || "");

    useEffect(() => {
        setQ(params.get("q") || "");
        setDates({ start: params.get("checkIn"), end: params.get("checkOut") });
        setGuests(params.get("guests") || "");
    }, [params]);

    const navigate = useNavigate();
    const submit = () => {
        const next = new URLSearchParams();
        if (q.trim()) next.set("q", q.trim());
        if (dates.start && dates.end) {
            next.set("checkIn", dates.start);
            next.set("checkOut", dates.end);
        }
        if (Number(guests) > 0) next.set("guests", guests);
        navigate(`/search?${next}`);
    };
    return { q, setQ, dates, setDates, guests, setGuests, submit };
}

function SearchBar() {
    const s = useSearchState();
    const [open, setOpen] = useState(null); // "dates" | "guests"
    const seg = "min-w-0 rounded-full px-5 py-2 text-left transition hover:bg-slate-100";
    const label = "block text-[11px] font-bold uppercase tracking-wide text-slate-800";

    return (
        <form
            role="search"
            onSubmit={e => {
                e.preventDefault();
                setOpen(null);
                s.submit();
            }}
            className="relative flex w-full max-w-2xl items-center rounded-full border border-slate-300 bg-white shadow-sm transition hover:shadow-md"
        >
            <label className={`${seg} flex-[1.3]`}>
                <span className={label}>Where</span>
                <input value={s.q} onChange={e => s.setQ(e.target.value)} onFocus={() => setOpen(null)} placeholder="Search destinations" className="w-full bg-transparent text-sm outline-none placeholder:text-slate-500" />
            </label>
            <span className="h-8 w-px bg-slate-200" />
            <button type="button" className={`${seg} flex-1 ${open === "dates" ? "bg-slate-100" : ""}`} onClick={() => setOpen(o => (o === "dates" ? null : "dates"))} aria-expanded={open === "dates"}>
                <span className={label}>When</span>
                <span className={`block truncate text-sm ${s.dates.start ? "text-slate-900" : "text-slate-500"}`}>{datesText(s.dates.start, s.dates.end) || "Add dates"}</span>
            </button>
            <span className="h-8 w-px bg-slate-200" />
            <button type="button" className={`${seg} flex-1 ${open === "guests" ? "bg-slate-100" : ""}`} onClick={() => setOpen(o => (o === "guests" ? null : "guests"))} aria-expanded={open === "guests"}>
                <span className={label}>Who</span>
                <span className={`block truncate text-sm ${s.guests ? "text-slate-900" : "text-slate-500"}`}>{s.guests ? `${s.guests} guest${s.guests > 1 ? "s" : ""}` : "Add guests"}</span>
            </button>
            <button type="submit" className="mr-2 flex h-10 w-10 flex-none items-center justify-center rounded-full bg-brand-500 text-white transition hover:bg-brand-600" aria-label="Search">
                <Search className="h-4 w-4" strokeWidth={2.5} />
            </button>

            <Popover open={open === "dates"} onClose={() => setOpen(null)} className="left-1/2 top-full w-[720px] -translate-x-1/2">
                <RangeCalendar
                    start={s.dates.start}
                    end={s.dates.end}
                    onChange={d => {
                        s.setDates(d);
                        if (d.end) setOpen("guests");
                    }}
                />
                <div className="mt-4 flex justify-between border-t border-slate-100 pt-4">
                    <button type="button" className="btn-ghost underline" onClick={() => s.setDates({ start: null, end: null })}>Clear dates</button>
                    <button type="button" className="btn-secondary px-4 py-2" onClick={() => setOpen(null)}>Done</button>
                </div>
            </Popover>
            <Popover open={open === "guests"} onClose={() => setOpen(null)} className="right-0 top-full w-80">
                <GuestStepper value={s.guests} onChange={s.setGuests} />
            </Popover>
        </form>
    );
}

// Phones: a compact pill that opens the search as a full sheet.
function MobileSearch() {
    const s = useSearchState();
    const [open, setOpen] = useState(false);
    return (
        <>
            <button onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-full border border-slate-300 px-5 py-2.5 text-left shadow-sm">
                <Search className="h-5 w-5 flex-none" strokeWidth={2.5} />
                <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{s.q || "Where to?"}</span>
                    <span className="block truncate text-xs text-slate-500">
                        {datesText(s.dates.start, s.dates.end) || "Any week"} · {s.guests ? `${s.guests} guests` : "Add guests"}
                    </span>
                </span>
            </button>
            <Modal
                open={open}
                onClose={() => setOpen(false)}
                title="Search stays"
                footer={
                    <div className="flex items-center justify-between">
                        <button className="btn-ghost underline" onClick={() => { s.setQ(""); s.setDates({ start: null, end: null }); s.setGuests(""); }}>Clear all</button>
                        <button className="btn-primary" onClick={() => { setOpen(false); s.submit(); }}>
                            <Search className="h-4 w-4" /> Search
                        </button>
                    </div>
                }
            >
                <label className="block">
                    <span className="label">Where</span>
                    <input className="input" value={s.q} onChange={e => s.setQ(e.target.value)} placeholder="Search destinations" />
                </label>
                <p className="label mt-6 flex items-center gap-2"><CalendarRange className="h-4 w-4" /> When {datesText(s.dates.start, s.dates.end) && <span className="font-normal text-slate-500">· {datesText(s.dates.start, s.dates.end)}</span>}</p>
                <RangeCalendar start={s.dates.start} end={s.dates.end} onChange={s.setDates} />
                <div className="mt-6 border-t border-slate-100 pt-5">
                    <GuestStepper value={s.guests} onChange={s.setGuests} />
                </div>
            </Modal>
        </>
    );
}

function UserMenu() {
    const { user, logout } = useAuth();
    const { unread } = useUnread();
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    const navigate = useNavigate();

    useEffect(() => {
        if (!open) return;
        const close = e => !ref.current?.contains(e.target) && setOpen(false);
        const esc = e => e.key === "Escape" && setOpen(false);
        document.addEventListener("mousedown", close);
        document.addEventListener("keydown", esc);
        return () => {
            document.removeEventListener("mousedown", close);
            document.removeEventListener("keydown", esc);
        };
    }, [open]);

    const item = "flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-slate-50";
    const divider = <div className="my-2 border-t border-slate-100" />;

    return (
        <div className="relative" ref={ref}>
            <button
                onClick={() => setOpen(o => !o)}
                className="relative flex items-center gap-2 rounded-full border border-slate-300 py-1.5 pl-3 pr-1.5 transition hover:shadow-md"
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={unread ? `Account menu, ${unread} unread messages` : "Account menu"}
            >
                <Menu className="h-4 w-4" />
                {user ? (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-sm font-semibold text-white">
                        {user.name.charAt(0).toUpperCase()}
                    </span>
                ) : (
                    <CircleUserRound className="h-8 w-8 text-slate-500" strokeWidth={1.5} />
                )}
                {unread > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-brand-500 px-1 text-[10px] font-bold text-white">
                        {unread > 9 ? "9+" : unread}
                    </span>
                )}
            </button>
            {open && (
                <div role="menu" className="animate-pop absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white py-2 shadow-xl" onClick={() => setOpen(false)}>
                    {user ? (
                        <>
                            <p className="px-4 pb-2 pt-1 text-xs text-slate-500">
                                Signed in as <span className="font-semibold text-slate-700">{user.name}</span>
                                {user.isDemo && <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">demo</span>}
                            </p>
                            <Link role="menuitem" to="/account/trips" className={item}><CalendarDays className="h-4 w-4" /> Trips</Link>
                            <Link role="menuitem" to="/account/wishlists" className={item}><Heart className="h-4 w-4" /> Wishlists</Link>
                            <Link role="menuitem" to="/account/inbox" className={item}>
                                <MessageSquare className="h-4 w-4" /> Messages
                                {unread > 0 && <span className="ml-auto rounded-full bg-brand-500 px-2 text-xs font-bold text-white">{unread}</span>}
                            </Link>
                            {divider}
                            <Link role="menuitem" to="/hosting" className={item}><LayoutDashboard className="h-4 w-4" /> Host dashboard</Link>
                            <Link role="menuitem" to="/hosting/listings" className={item}><Building2 className="h-4 w-4" /> Your listings</Link>
                            {divider}
                            <Link role="menuitem" to="/account" className={item}><User className="h-4 w-4" /> Profile</Link>
                            <button role="menuitem" className={`${item} w-full text-left`} onClick={() => { logout(); navigate("/"); }}>
                                <LogOut className="h-4 w-4" /> Log out
                            </button>
                        </>
                    ) : (
                        <>
                            <Link role="menuitem" to="/login" className={`${item} font-semibold`}>Log in</Link>
                            <Link role="menuitem" to="/register" className={item}>Sign up</Link>
                            {divider}
                            <Link role="menuitem" to="/hosting/listings/new" className={item}>Host your place</Link>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

export default function Header() {
    const { user } = useAuth();
    return (
        <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
            <div className="page flex h-20 items-center justify-between gap-4">
                <Logo />
                <div className="hidden flex-1 justify-center md:flex">
                    <SearchBar />
                </div>
                <div className="flex items-center gap-2">
                    <NavLink to={user ? "/hosting" : "/hosting/listings/new"} className="hidden rounded-full px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 xl:block">
                        {user ? "Switch to hosting" : "Host your place"}
                    </NavLink>
                    <UserMenu />
                </div>
            </div>
            <div className="page pb-3 md:hidden">
                <MobileSearch />
            </div>
        </header>
    );
}
