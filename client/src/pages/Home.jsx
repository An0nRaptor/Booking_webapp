import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Map as MapIcon, ShieldCheck, CalendarCheck, MessagesSquare } from "lucide-react";
import { api } from "../api.js";
import { CATEGORIES } from "../lib.js";
import PlaceCard, { CardSkeleton } from "../components/PlaceCard.jsx";
import { ErrorBox } from "../components/ui.jsx";

function Row({ title, subtitle, to, places }) {
    return (
        <section className="mt-14">
            <div className="mb-6 flex items-end justify-between gap-4">
                <div>
                    <h2 className="text-2xl">{title}</h2>
                    {subtitle && <p className="mt-1 text-slate-500">{subtitle}</p>}
                </div>
                <Link to={to} className="flex flex-none items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline">
                    Show all <ArrowRight className="h-4 w-4" />
                </Link>
            </div>
            <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
                {places ? places.map((p, i) => <PlaceCard key={p._id} place={p} priority={i < 4} />) : Array.from({ length: 4 }, (_, i) => <CardSkeleton key={i} />)}
            </div>
        </section>
    );
}

export default function Home() {
    const [topRated, setTopRated] = useState(null);
    const [latest, setLatest] = useState(null);
    const [counts, setCounts] = useState({});
    const [error, setError] = useState("");
    const navigate = useNavigate();

    useEffect(() => {
        Promise.all([api("/places?sort=rating"), api("/places?sort=newest"), api("/places/facets")])
            .then(([rated, newest, facets]) => {
                setTopRated(rated.items.slice(0, 4));
                setLatest(newest.items.slice(0, 8));
                setCounts(facets.categories);
            })
            .catch(err => {
                setError(err.message);
                setTopRated([]);
                setLatest([]);
            });
    }, []);

    return (
        <div className="page py-8">
            <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-rose-800 px-6 py-12 text-white sm:px-12 sm:py-16">
                <div aria-hidden="true" className="absolute -right-16 -top-16 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
                <div aria-hidden="true" className="absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-amber-300/20 blur-3xl" />
                <div className="relative grid items-end gap-10 lg:grid-cols-[1fr_auto]">
                    <div className="max-w-xl">
                        <p className="text-sm font-semibold uppercase tracking-widest text-white/80">Stays across India</p>
                        <h1 className="mt-3 text-4xl font-extrabold leading-tight text-white sm:text-5xl">Find a place that feels like home.</h1>
                        <p className="mt-4 text-lg text-white/85">
                            Search by map, dates and budget, book in a few clicks and message your host. Or list your own place and run it from a host dashboard.
                        </p>
                        <div className="mt-8 flex flex-wrap gap-3">
                            <Link to="/search" className="btn bg-white text-brand-600 hover:bg-brand-50">
                                <MapIcon className="h-4 w-4" /> Explore on the map
                            </Link>
                            <Link to="/hosting/listings/new" className="btn border border-white/50 text-white hover:bg-white/10">Become a host</Link>
                        </div>
                    </div>
                    <ul className="grid gap-3 text-sm text-white/90 sm:grid-cols-3 lg:grid-cols-1">
                        <li className="flex items-center gap-2"><CalendarCheck className="h-4 w-4" /> Live availability and pricing</li>
                        <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Verified reviews from real stays</li>
                        <li className="flex items-center gap-2"><MessagesSquare className="h-4 w-4" /> Message your host</li>
                    </ul>
                </div>
            </section>

            <section className="mt-12">
                <h2 className="mb-5 text-2xl">Browse by type</h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {CATEGORIES.map(({ id, label, icon: Icon }) => (
                        <button
                            key={id}
                            onClick={() => navigate(`/search?category=${id}`)}
                            className="group flex items-center gap-3 rounded-2xl border border-slate-200 p-4 text-left transition hover:border-slate-900 hover:shadow-md"
                        >
                            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition group-hover:bg-brand-500 group-hover:text-white">
                                <Icon className="h-5 w-5" />
                            </span>
                            <span>
                                <span className="block font-semibold">{label}</span>
                                <span className="text-sm text-slate-500">{counts[id] ? `${counts[id]} stays` : " "}</span>
                            </span>
                        </button>
                    ))}
                </div>
            </section>

            <ErrorBox className="mt-8">{error}</ErrorBox>

            <Row title="Guest favourites" subtitle="The highest-rated stays, from verified reviews" to="/search?sort=rating" places={topRated} />
            <Row title="New on TravelNest" to="/search?sort=newest" places={latest?.slice(0, 4)} />
        </div>
    );
}
