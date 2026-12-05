import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Wallet, CalendarClock, Percent, Star, Building2, Plus, MessageSquare } from "lucide-react";
import { api } from "../../api.js";
import { formatDate, money, moneyShort, nightsBetween, plural, thumb } from "../../lib.js";
import { Avatar, EmptyState, ErrorBox, PageLoader } from "../../components/ui.jsx";
import { ReviewItem } from "../../components/Reviews.jsx";

// Chart colours: validated with the dataviz palette script (light mode).
// Upcoming (orange) is below 3:1 on white, so the table view is the relief.
const SERIES = [
    { key: "earned", label: "Earned", color: "#257de0" },
    { key: "upcoming", label: "Upcoming", color: "#f47230" }
];

function StatTile({ icon: Icon, label, value, note }) {
    return (
        <div className="card p-5">
            <p className="flex items-center gap-2 text-sm text-slate-500"><Icon className="h-4 w-4" /> {label}</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
            {note && <p className="mt-1 text-xs text-slate-500">{note}</p>}
        </div>
    );
}

const monthName = (m, opts = { month: "short" }) => new Date(`${m}-01`).toLocaleDateString("en-IN", { ...opts, timeZone: "UTC" });

// Nice round axis maximum and 4 ticks.
function axisTicks(max) {
    if (!max) return [0, 1000, 2000, 3000, 4000];
    const raw = max / 4;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => s >= raw);
    return [0, 1, 2, 3, 4].map(i => i * step);
}

// Stacked columns per month: earned (past stays) and upcoming (booked).
function EarningsChart({ months }) {
    const [hover, setHover] = useState(null);
    const [asTable, setAsTable] = useState(false);
    const W = 640;
    const H = 240;
    const pad = { top: 12, right: 8, bottom: 28, left: 48 };
    const totals = months.map(m => m.earned + m.upcoming);
    const ticks = axisTicks(Math.max(...totals));
    const top = ticks[ticks.length - 1];
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const band = plotW / months.length;
    const barW = Math.min(24, band * 0.55);
    const y = v => pad.top + plotH - (v / top) * plotH;
    const nowMonth = new Date().toISOString().slice(0, 7);

    return (
        <div className="card p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-lg">Earnings by month</h2>
                    <p className="text-sm text-slate-500">By the month a stay starts · last 6 months and next 3</p>
                </div>
                <div className="flex items-center gap-4 text-sm text-slate-600">
                    {SERIES.map(s => (
                        <span key={s.key} className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} aria-hidden="true" /> {s.label}
                        </span>
                    ))}
                    <button onClick={() => setAsTable(t => !t)} className="font-semibold underline">{asTable ? "Chart" : "Table"}</button>
                </div>
            </div>

            {asTable ? (
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 text-left text-slate-500">
                            <th className="py-2 font-medium">Month</th>
                            <th className="py-2 text-right font-medium">Earned</th>
                            <th className="py-2 text-right font-medium">Upcoming</th>
                            <th className="py-2 text-right font-medium">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        {months.map(m => (
                            <tr key={m.month} className="border-b border-slate-100">
                                <td className="py-2">{monthName(m.month, { month: "long", year: "numeric" })}</td>
                                <td className="py-2 text-right tabular-nums">{money(m.earned)}</td>
                                <td className="py-2 text-right tabular-nums">{money(m.upcoming)}</td>
                                <td className="py-2 text-right font-semibold tabular-nums">{money(m.earned + m.upcoming)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            ) : (
                <div className="relative">
                    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Earnings by month, columns stacked by earned and upcoming. Use the Table button for values.">
                        {ticks.map(t => (
                            <g key={t}>
                                <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth="1" />
                                <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="#64748b">{moneyShort(t)}</text>
                            </g>
                        ))}
                        {months.map((m, i) => {
                            const cx = pad.left + band * i + band / 2;
                            const x = cx - barW / 2;
                            const earnedH = (m.earned / top) * plotH;
                            const upH = (m.upcoming / top) * plotH;
                            const base = pad.top + plotH;
                            const gap = m.earned && m.upcoming ? 2 : 0;
                            const r = 4;
                            // Top segment gets the rounded data-end; baseline stays square.
                            const seg = (yTop, h, rounded) =>
                                rounded && h > r
                                    ? `M${x},${yTop + h} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + barW - r} Q${x + barW},${yTop} ${x + barW},${yTop + r} V${yTop + h} Z`
                                    : `M${x},${yTop + h} V${yTop} H${x + barW} V${yTop + h} Z`;
                            return (
                                <g key={m.month}>
                                    {m.earned > 0 && <path d={seg(base - earnedH, earnedH, !m.upcoming)} fill={SERIES[0].color} />}
                                    {m.upcoming > 0 && <path d={seg(base - earnedH - upH - gap, upH, true)} fill={SERIES[1].color} />}
                                    <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill={m.month === nowMonth ? "#0f172a" : "#64748b"} fontWeight={m.month === nowMonth ? 700 : 400}>
                                        {monthName(m.month)}
                                    </text>
                                    {/* Hit target: the whole column band. */}
                                    <rect
                                        x={pad.left + band * i}
                                        y={pad.top}
                                        width={band}
                                        height={plotH}
                                        fill={hover === i ? "rgba(15,23,42,0.04)" : "transparent"}
                                        onMouseEnter={() => setHover(i)}
                                        onMouseLeave={() => setHover(null)}
                                    />
                                </g>
                            );
                        })}
                        <line x1={pad.left} x2={W - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke="#cbd5e1" strokeWidth="1" />
                    </svg>
                    {hover !== null && (
                        <div
                            className="pointer-events-none absolute z-10 w-44 -translate-x-1/2 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg"
                            style={{ left: `${((pad.left + band * hover + band / 2) / W) * 100}%`, top: 0 }}
                        >
                            <p className="mb-1.5 font-semibold text-slate-900">{monthName(months[hover].month, { month: "long", year: "numeric" })}</p>
                            {SERIES.map(s => (
                                <p key={s.key} className="flex items-center justify-between gap-2 text-slate-600">
                                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />{s.label}</span>
                                    <span className="font-semibold tabular-nums text-slate-900">{money(months[hover][s.key])}</span>
                                </p>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// One bar per listing: share of open nights booked in the next 30 days.
function OccupancyBars({ listings }) {
    return (
        <div className="card p-5">
            <h2 className="text-lg">Occupancy, next 30 days</h2>
            <p className="mb-5 text-sm text-slate-500">Booked nights out of the nights you’re open</p>
            <ul className="space-y-4">
                {listings.map(l => (
                    <li key={l._id}>
                        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                            <Link to={`/hosting/calendar/${l._id}`} className="truncate font-medium hover:underline">{l.title}</Link>
                            <span className="flex-none font-semibold tabular-nums">{l.occupancy}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100" title={`${l.bookedNights} of ${l.openNights} open nights booked`}>
                            <div className="h-full rounded-full" style={{ width: `${Math.min(100, l.occupancy)}%`, background: SERIES[0].color }} />
                        </div>
                        <p className="mt-1 text-xs text-slate-500">{l.bookedNights} of {l.openNights} open nights booked</p>
                    </li>
                ))}
            </ul>
        </div>
    );
}

export default function Dashboard() {
    const [data, setData] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        api("/host/overview").then(setData).catch(err => setError(err.message));
    }, []);

    if (error) return <ErrorBox>{error}</ErrorBox>;
    if (!data) return <PageLoader />;

    if (data.totals.listings === 0) {
        return (
            <EmptyState icon={Building2} title="Start hosting on TravelNest" action={<Link to="/hosting/listings/new" className="btn-primary"><Plus className="h-4 w-4" /> List your place</Link>}>
                Add your first listing and this dashboard fills up with bookings, earnings, occupancy and reviews.
            </EmptyState>
        );
    }

    const t = data.totals;
    const replyReviews = data.reviews.filter(r => !r.hostReply?.text).length;

    return (
        <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-3xl">Host dashboard</h1>
                    <p className="text-slate-500">{plural(t.listings, "listing")} · {plural(t.bookings, "reservation")} in total</p>
                </div>
                <Link to="/hosting/listings/new" className="btn-primary"><Plus className="h-4 w-4" /> New listing</Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatTile icon={Wallet} label="Earned" value={money(t.earned)} note="From completed stays" />
                <StatTile icon={CalendarClock} label="Upcoming" value={money(t.upcoming)} note="Booked, not yet stayed" />
                <StatTile icon={Percent} label="Occupancy" value={`${t.occupancy30}%`} note="Next 30 days, all listings" />
                <StatTile icon={Star} label="Rating" value={t.reviews ? t.rating.toFixed(2) : "–"} note={t.reviews ? `From ${plural(t.reviews, "review")}` : "No reviews yet"} />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
                <EarningsChart months={data.months} />
                <OccupancyBars listings={data.listings} />
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
                <section className="card p-5">
                    <div className="mb-4 flex items-center justify-between">
                        <h2 className="text-lg">Upcoming stays</h2>
                        <Link to="/hosting/reservations" className="text-sm font-semibold underline">All reservations</Link>
                    </div>
                    {data.upcomingStays.length === 0 ? (
                        <p className="text-sm text-slate-500">No upcoming stays yet.</p>
                    ) : (
                        <ul className="divide-y divide-slate-100">
                            {data.upcomingStays.map(b => {
                                const now = new Date(b.checkIn) <= new Date();
                                return (
                                    <li key={b._id} className="flex items-center gap-3 py-3">
                                        <Avatar name={b.name} className="h-10 w-10" />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-medium">{b.name} <span className="font-normal text-slate-500">· {plural(b.numberOfGuests, "guest")}</span></p>
                                            <p className="truncate text-sm text-slate-500">{b.placeTitle}</p>
                                        </div>
                                        <div className="flex-none text-right text-sm">
                                            <p className={now ? "font-semibold text-emerald-700" : "font-medium"}>{now ? "Staying now" : formatDate(b.checkIn, { year: undefined })}</p>
                                            <p className="text-slate-500">{plural(nightsBetween(b.checkIn, b.checkOut), "night")} · {money(b.price)}</p>
                                        </div>
                                        <Link to={`/account/inbox/${b._id}`} className="rounded-full p-2 hover:bg-slate-100" aria-label={`Message ${b.name}`}>
                                            <MessageSquare className="h-4 w-4" />
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>

                <section className="card p-5">
                    <div className="mb-4 flex items-center justify-between">
                        <h2 className="text-lg">Recent reviews</h2>
                        {replyReviews > 0 && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">{plural(replyReviews, "review")} to reply to</span>}
                    </div>
                    {data.reviews.length === 0 ? (
                        <p className="text-sm text-slate-500">Reviews from your guests will show up here.</p>
                    ) : (
                        <div className="space-y-6">
                            {data.reviews.map(r => (
                                <div key={r._id}>
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{r.placeTitle}</p>
                                    <ReviewItem
                                        review={r}
                                        isHost
                                        onChange={updated => setData(d => ({ ...d, reviews: d.reviews.map(x => (x._id === updated._id ? { ...x, hostReply: updated.hostReply } : x)) }))}
                                    />
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>

            <section className="card overflow-hidden">
                <h2 className="p-5 pb-3 text-lg">Your listings</h2>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-sm">
                        <thead>
                            <tr className="border-y border-slate-200 bg-slate-50 text-left text-slate-500">
                                <th className="px-5 py-2 font-medium">Listing</th>
                                <th className="px-3 py-2 text-right font-medium">Nightly</th>
                                <th className="px-3 py-2 text-right font-medium">Reservations</th>
                                <th className="px-3 py-2 text-right font-medium">Earned</th>
                                <th className="px-3 py-2 text-right font-medium">Rating</th>
                                <th className="px-5 py-2" />
                            </tr>
                        </thead>
                        <tbody>
                            {data.listings.map(l => (
                                <tr key={l._id} className="border-b border-slate-100">
                                    <td className="px-5 py-3">
                                        <span className="flex items-center gap-3">
                                            {l.photo && <img src={thumb(l.photo)} alt="" className="h-10 w-14 rounded-lg object-cover" loading="lazy" />}
                                            <span className="font-medium">{l.title}</span>
                                        </span>
                                    </td>
                                    <td className="px-3 py-3 text-right tabular-nums">{money(l.price)}</td>
                                    <td className="px-3 py-3 text-right tabular-nums">{l.bookings}</td>
                                    <td className="px-3 py-3 text-right tabular-nums">{money(l.earned)}</td>
                                    <td className="px-3 py-3 text-right tabular-nums">{l.rating.count ? `${l.rating.avg.toFixed(2)} (${l.rating.count})` : "New"}</td>
                                    <td className="px-5 py-3 text-right">
                                        <Link to={`/hosting/calendar/${l._id}`} className="font-semibold underline">Calendar</Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
