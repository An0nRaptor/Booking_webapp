import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, MessageSquare } from "lucide-react";
import { api } from "../../api.js";
import { formatDate, money, nightsBetween, plural, thumb } from "../../lib.js";
import { Avatar, EmptyState, ErrorBox, PageLoader, Tabs } from "../../components/ui.jsx";

export default function Reservations() {
    const [when, setWhen] = useState("upcoming");
    const [list, setList] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        setList(null);
        api(`/host/reservations?when=${when}`).then(setList).catch(err => setError(err.message));
    }, [when]);

    const now = new Date();
    return (
        <div>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl">Reservations</h1>
                <Tabs
                    label="Reservations"
                    value={when}
                    onChange={setWhen}
                    options={[
                        { value: "upcoming", label: "Upcoming" },
                        { value: "past", label: "Completed" },
                        { value: "all", label: "All" }
                    ]}
                />
            </div>
            <ErrorBox>{error}</ErrorBox>
            {!list ? (
                <PageLoader />
            ) : list.length === 0 ? (
                <EmptyState icon={ClipboardList} title="No reservations here">Bookings on your listings show up here.</EmptyState>
            ) : (
                <div className="card overflow-x-auto">
                    <table className="w-full min-w-[720px] text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-500">
                                <th className="px-5 py-3 font-medium">Guest</th>
                                <th className="px-3 py-3 font-medium">Listing</th>
                                <th className="px-3 py-3 font-medium">Dates</th>
                                <th className="px-3 py-3 font-medium">Status</th>
                                <th className="px-3 py-3 text-right font-medium">Payout</th>
                                <th className="px-5 py-3" />
                            </tr>
                        </thead>
                        <tbody>
                            {list.map(b => {
                                const status =
                                    new Date(b.checkOut) <= now ? ["Completed", "bg-slate-100 text-slate-600"] : new Date(b.checkIn) <= now ? ["Staying now", "bg-emerald-50 text-emerald-700"] : ["Confirmed", "bg-sky-50 text-sky-700"];
                                return (
                                    <tr key={b._id} className="border-b border-slate-100 last:border-0">
                                        <td className="px-5 py-3">
                                            <span className="flex items-center gap-3">
                                                <Avatar name={b.name} className="h-9 w-9 text-sm" />
                                                <span>
                                                    <span className="block font-medium">{b.name}</span>
                                                    <span className="text-xs text-slate-500">{plural(b.numberOfGuests, "guest")}</span>
                                                </span>
                                            </span>
                                        </td>
                                        <td className="px-3 py-3">
                                            <span className="flex items-center gap-2">
                                                {b.place?.photos?.[0] && <img src={thumb(b.place.photos[0])} alt="" className="h-8 w-10 rounded object-cover" loading="lazy" />}
                                                <span className="max-w-[220px] truncate">{b.place?.title}</span>
                                            </span>
                                        </td>
                                        <td className="px-3 py-3 whitespace-nowrap">
                                            {formatDate(b.checkIn, { year: undefined })} – {formatDate(b.checkOut)}
                                            <span className="block text-xs text-slate-500">{plural(nightsBetween(b.checkIn, b.checkOut), "night")}</span>
                                        </td>
                                        <td className="px-3 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${status[1]}`}>{status[0]}</span></td>
                                        <td className="px-3 py-3 text-right font-semibold tabular-nums">{money(b.price)}</td>
                                        <td className="px-5 py-3 text-right">
                                            <Link to={`/account/inbox/${b._id}`} className="inline-flex items-center gap-1 font-semibold underline"><MessageSquare className="h-4 w-4" /> Message</Link>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
