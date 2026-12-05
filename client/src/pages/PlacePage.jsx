import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { MapPin, Users, Clock, ArrowLeft, Share, Star, Sparkles } from "lucide-react";
import { api } from "../api.js";
import { CATEGORIES, PERKS, dayLabel, hour, latLng, money } from "../lib.js";
import Gallery from "../components/Gallery.jsx";
import BookingWidget from "../components/BookingWidget.jsx";
import Reviews from "../components/Reviews.jsx";
import { HeartButton } from "../wishlists.jsx";
import { useToast } from "../toast.jsx";
import { Avatar, EmptyState, PageLoader } from "../components/ui.jsx";

const SearchMap = lazy(() => import("../components/SearchMap.jsx"));

// Mounts its children only once they scroll near the viewport, so the map
// library isn't downloaded for visitors who never get that far.
function WhenVisible({ children, className, fallback }) {
    const ref = useRef(null);
    const [seen, setSeen] = useState(false);
    useEffect(() => {
        if (seen || !ref.current) return;
        const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { rootMargin: "400px" });
        io.observe(ref.current);
        return () => io.disconnect();
    }, [seen]);
    return <div ref={ref} className={className}>{seen ? children : fallback}</div>;
}

export default function PlacePage() {
    const { id } = useParams();
    const [params] = useSearchParams();
    const [place, setPlace] = useState(null);
    const [error, setError] = useState("");
    const [dates, setDates] = useState({ start: params.get("checkIn"), end: params.get("checkOut") });
    const toast = useToast();
    const widgetRef = useRef(null);

    useEffect(() => {
        setPlace(null);
        setError("");
        api(`/places/${id}`).then(setPlace).catch(err => setError(err.message));
    }, [id]);

    useEffect(() => {
        if (place) document.title = `${place.title} · TravelNest`;
        return () => {
            document.title = "TravelNest · Find your next stay";
        };
    }, [place]);

    if (error) {
        return (
            <div className="page py-16">
                <EmptyState title="We couldn’t find that stay" action={<Link to="/search" className="btn-secondary">Back to all stays</Link>}>{error}</EmptyState>
            </div>
        );
    }
    if (!place) return <PageLoader />;

    const perks = PERKS.filter(p => place.perks?.includes(p.id));
    const category = CATEGORIES.find(c => c.id === place.category);
    const share = async () => {
        const url = window.location.href.split("?")[0];
        try {
            if (navigator.share) await navigator.share({ title: place.title, url });
            else {
                await navigator.clipboard.writeText(url);
                toast("Link copied");
            }
        } catch {
            /* share sheet dismissed */
        }
    };
    const where = latLng(place);

    return (
        <div className="page py-6 pb-28 sm:py-8 lg:pb-8">
            <Link to="/search" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
                <ArrowLeft className="h-4 w-4" /> All stays
            </Link>
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                    <h1 className="text-2xl sm:text-3xl">{place.title}</h1>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        {place.rating?.count ? (
                            <a href="#reviews" className="inline-flex items-center gap-1 font-semibold underline">
                                <Star className="h-4 w-4 fill-current" /> {place.rating.avg.toFixed(2)} · {place.rating.count} reviews
                            </a>
                        ) : (
                            <span className="inline-flex items-center gap-1 font-semibold"><Sparkles className="h-4 w-4" /> New listing</span>
                        )}
                        <span aria-hidden="true">·</span>
                        <a href="#location" className="inline-flex items-center gap-1 font-semibold underline">
                            <MapPin className="h-4 w-4" /> {place.address}
                        </a>
                    </p>
                </div>
                <div className="flex items-center gap-1">
                    <button onClick={share} className="btn-ghost underline"><Share className="h-4 w-4" /> Share</button>
                    <span className="flex items-center rounded-xl px-1 hover:bg-slate-100">
                        <HeartButton place={place} className="[&_svg]:h-5 [&_svg]:w-5 [&_svg]:fill-transparent [&_svg]:text-slate-900 [&[aria-pressed=true]_svg]:fill-brand-500 [&[aria-pressed=true]_svg]:text-brand-500" />
                        <span className="pr-2 text-sm font-semibold underline">Save</span>
                    </span>
                </div>
            </div>

            <div className="mt-6">
                <Gallery photos={place.photos} title={place.title} />
            </div>

            <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_380px]">
                <div>
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
                        <div>
                            <h2 className="text-xl">
                                {category ? `${category.label} stay` : "Stay"} hosted by {place.owner?.name || "a TravelNest host"}
                            </h2>
                            <p className="mt-1 flex items-center gap-1.5 text-slate-600">
                                <Users className="h-4 w-4" /> Up to {place.maxGuests} guest{place.maxGuests > 1 ? "s" : ""}
                                {place.owner?.createdAt && <span className="text-slate-400">· Hosting since {new Date(place.owner.createdAt).getFullYear()}</span>}
                            </p>
                        </div>
                        <Avatar name={place.owner?.name || "T"} className="h-12 w-12 text-lg" />
                    </div>

                    {place.description && (
                        <section className="border-b border-slate-200 py-8">
                            <h2 className="mb-3 text-xl">About this place</h2>
                            <p className="whitespace-pre-line leading-relaxed text-slate-700">{place.description}</p>
                        </section>
                    )}

                    {perks.length > 0 && (
                        <section className="border-b border-slate-200 py-8">
                            <h2 className="mb-5 text-xl">What this place offers</h2>
                            <ul className="grid gap-4 sm:grid-cols-2">
                                {perks.map(({ id: perkId, label, icon: Icon }) => (
                                    <li key={perkId} className="flex items-center gap-3 text-slate-700">
                                        <Icon className="h-6 w-6 text-slate-500" strokeWidth={1.5} /> {label}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    <section className="py-8">
                        <h2 className="mb-5 text-xl">Things to know</h2>
                        <div className="grid gap-6 sm:grid-cols-2">
                            <div>
                                <h3 className="mb-2 flex items-center gap-2 text-base"><Clock className="h-4 w-4" /> House times</h3>
                                <p className="text-slate-600">Check-in after {hour(place.checkIn)}</p>
                                <p className="text-slate-600">Checkout before {hour(place.checkOut)}</p>
                            </div>
                            {place.extraInfo && (
                                <div>
                                    <h3 className="mb-2 text-base">House rules</h3>
                                    <p className="whitespace-pre-line text-slate-600">{place.extraInfo}</p>
                                </div>
                            )}
                        </div>
                    </section>
                </div>

                <aside ref={widgetRef} className="scroll-mt-28">
                    <div className="lg:sticky lg:top-28">
                        <BookingWidget place={place} dates={dates} onDatesChange={setDates} />
                    </div>
                </aside>
            </div>

            <Reviews place={place} />

            <section id="location" className="scroll-mt-28 py-10">
                <h2 className="text-2xl">Where you’ll be</h2>
                <p className="mb-6 mt-1 text-slate-600">{place.address}</p>
                {where ? (
                    <WhenVisible className="h-[420px] overflow-hidden rounded-2xl border border-slate-200" fallback={<div className="h-full bg-slate-100" />}>
                        <Suspense fallback={<div className="h-full animate-pulse bg-slate-100" />}>
                            <SearchMap places={[place]} single />
                        </Suspense>
                    </WhenVisible>
                ) : (
                    <a href={`https://maps.google.com/?q=${encodeURIComponent(place.address)}`} target="_blank" rel="noreferrer" className="btn-secondary">
                        <MapPin className="h-4 w-4" /> Open in Google Maps
                    </a>
                )}
            </section>

            {/* Phones: price and a shortcut to the booking box. */}
            <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
                <div className="text-sm">
                    <p><span className="text-base font-semibold">{money(place.price)}</span> night</p>
                    {dates.start && dates.end && <p className="font-semibold underline">{dayLabel(dates.start)} – {dayLabel(dates.end)}</p>}
                </div>
                <button onClick={() => widgetRef.current?.scrollIntoView({ behavior: "smooth" })} className="btn-primary">Reserve</button>
            </div>
        </div>
    );
}
