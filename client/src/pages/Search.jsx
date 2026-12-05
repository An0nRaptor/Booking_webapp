import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { SearchX, SlidersHorizontal, Map as MapIcon, List, X, LayoutGrid } from "lucide-react";
import { api } from "../api.js";
import { CATEGORIES, PERKS, dayLabel, money, plural } from "../lib.js";
import PlaceCard, { CardSkeleton } from "../components/PlaceCard.jsx";
import { EmptyState, ErrorBox, Modal, Pagination, Spinner } from "../components/ui.jsx";

const SearchMap = lazy(() => import("../components/SearchMap.jsx"));

const SORTS = [
    { value: "recommended", label: "Recommended" },
    { value: "rating", label: "Top rated" },
    { value: "price_asc", label: "Price: low to high" },
    { value: "price_desc", label: "Price: high to low" },
    { value: "newest", label: "Newest" }
];

const FILTER_KEYS = ["minPrice", "maxPrice", "perks"];

// Price distribution bars above the range slider.
function PriceHistogram({ prices, min, max, lo, hi }) {
    const BINS = 24;
    const counts = useMemo(() => {
        const c = Array(BINS).fill(0);
        const span = max - min || 1;
        prices.forEach(p => c[Math.min(BINS - 1, Math.floor(((p - min) / span) * BINS))]++);
        return c;
    }, [prices, min, max]);
    const top = Math.max(...counts, 1);
    const span = max - min || 1;
    return (
        <div className="flex h-16 items-end gap-0.5 px-2" aria-hidden="true">
            {counts.map((c, i) => {
                const binLo = min + (span * i) / BINS;
                const inside = binLo + span / BINS > lo && binLo < hi;
                return <span key={i} className={`flex-1 rounded-t ${inside ? "bg-brand-400" : "bg-slate-200"}`} style={{ height: `${c ? Math.max(8, (c / top) * 100) : 0}%` }} />;
            })}
        </div>
    );
}

function FiltersDialog({ open, onClose, params, setParams, facets }) {
    const fmin = facets?.price.min ?? 0;
    const fmax = facets?.price.max ?? 50000;
    const [lo, setLo] = useState(fmin);
    const [hi, setHi] = useState(fmax);
    const [perks, setPerks] = useState([]);
    const [count, setCount] = useState(null);

    // Start from the current URL each time the dialog opens.
    useEffect(() => {
        if (!open) return;
        setLo(Number(params.get("minPrice")) || fmin);
        setHi(Number(params.get("maxPrice")) || fmax);
        setPerks((params.get("perks") || "").split(",").filter(Boolean));
    }, [open, params, fmin, fmax]);

    const draft = useMemo(() => {
        const next = new URLSearchParams(params);
        FILTER_KEYS.forEach(k => next.delete(k));
        next.delete("page");
        if (lo > fmin) next.set("minPrice", lo);
        if (hi < fmax) next.set("maxPrice", hi);
        if (perks.length) next.set("perks", perks.join(","));
        return next;
    }, [params, lo, hi, perks, fmin, fmax]);

    // Live "Show N stays" count while the filters change.
    useEffect(() => {
        if (!open) return;
        setCount(null);
        const t = setTimeout(() => api(`/places?${draft}`).then(d => setCount(d.total)).catch(() => {}), 250);
        return () => clearTimeout(t);
    }, [open, draft]);

    const step = 100;
    const range = "pointer-events-none absolute inset-x-0 top-0 h-6 w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:pointer-events-auto";

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Filters"
            size="max-w-2xl"
            footer={
                <div className="flex items-center justify-between">
                    <button className="btn-ghost underline" onClick={() => { setLo(fmin); setHi(fmax); setPerks([]); }}>Clear all</button>
                    <button className="btn bg-slate-900 text-white hover:bg-black" onClick={() => { setParams(draft); onClose(); }}>
                        {count === null ? <Spinner className="h-4 w-4" /> : `Show ${plural(count, "stay")}`}
                    </button>
                </div>
            }
        >
            <section>
                <h3 className="text-lg">Price range</h3>
                <p className="hint">Nightly prices before fees</p>
                {facets && <PriceHistogram prices={facets.price.prices} min={fmin} max={fmax} lo={lo} hi={hi} />}
                <div className="relative mx-2 h-6">
                    <div className="absolute inset-x-0 top-[11px] h-0.5 rounded bg-slate-200" />
                    <div className="absolute top-[11px] h-0.5 bg-slate-900" style={{ left: `${((lo - fmin) / (fmax - fmin || 1)) * 100}%`, right: `${100 - ((hi - fmin) / (fmax - fmin || 1)) * 100}%` }} />
                    <input type="range" className={`range-thumb ${range}`} min={fmin} max={fmax} step={step} value={lo} onChange={e => setLo(Math.min(Number(e.target.value), hi - step))} aria-label="Minimum price" />
                    <input type="range" className={`range-thumb ${range}`} min={fmin} max={fmax} step={step} value={hi} onChange={e => setHi(Math.max(Number(e.target.value), lo + step))} aria-label="Maximum price" />
                </div>
                <div className="mt-4 flex items-center gap-4">
                    <label className="flex-1 rounded-xl border border-slate-300 px-4 py-2">
                        <span className="block text-xs text-slate-500">Minimum</span>
                        <input type="number" className="w-full text-sm outline-none" value={lo} step={step} min={fmin} max={hi} onChange={e => setLo(Number(e.target.value) || fmin)} />
                    </label>
                    <span className="text-slate-400">–</span>
                    <label className="flex-1 rounded-xl border border-slate-300 px-4 py-2">
                        <span className="block text-xs text-slate-500">Maximum</span>
                        <input type="number" className="w-full text-sm outline-none" value={hi} step={step} min={lo} max={fmax} onChange={e => setHi(Number(e.target.value) || fmax)} />
                    </label>
                </div>
            </section>
            <section className="mt-8 border-t border-slate-200 pt-6">
                <h3 className="mb-4 text-lg">Amenities</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {PERKS.map(({ id, label, icon: Icon }) => {
                        const on = perks.includes(id);
                        return (
                            <label key={id} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition ${on ? "border-slate-900 bg-slate-50" : "border-slate-200 hover:border-slate-400"}`}>
                                <input type="checkbox" className="sr-only" checked={on} onChange={() => setPerks(p => (on ? p.filter(x => x !== id) : [...p, id]))} />
                                <Icon className="h-5 w-5" strokeWidth={1.75} /> {label}
                            </label>
                        );
                    })}
                </div>
            </section>
        </Modal>
    );
}

export function CategoryBar({ value, onChange, counts }) {
    const chip = active => `flex flex-none flex-col items-center gap-1.5 border-b-2 px-1 pb-2 pt-1 text-xs font-semibold transition ${active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"}`;
    return (
        <nav className="flex gap-8 overflow-x-auto" aria-label="Categories">
            <button className={chip(!value)} onClick={() => onChange(null)} aria-pressed={!value}>
                <LayoutGrid className="h-6 w-6" strokeWidth={1.5} /> All stays
            </button>
            {CATEGORIES.map(({ id, label, icon: Icon }) => (
                <button key={id} className={chip(value === id)} onClick={() => onChange(id)} aria-pressed={value === id}>
                    <Icon className="h-6 w-6" strokeWidth={1.5} />
                    <span>
                        {label}
                        {counts?.[id] ? <span className="ml-1 font-normal text-slate-400">{counts[id]}</span> : null}
                    </span>
                </button>
            ))}
        </nav>
    );
}

export default function Search() {
    const [params, setParams] = useSearchParams();
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [facets, setFacets] = useState(null);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [hovered, setHovered] = useState(null);
    const [followMap, setFollowMap] = useState(true);
    const [pendingBounds, setPendingBounds] = useState(null);
    const [showMap, setShowMap] = useState(false); // phones: list or map
    const topRef = useRef(null);

    const key = params.toString();
    useEffect(() => {
        let alive = true;
        setError("");
        setData(d => (d ? { ...d, loading: true } : null));
        api(`/places?${key}`)
            .then(d => alive && setData(d))
            .catch(err => {
                if (!alive) return;
                setError(err.message);
                setData({ items: [], total: 0, page: 1, pages: 1 });
            });
        return () => {
            alive = false;
        };
    }, [key]);

    useEffect(() => {
        api("/places/facets").then(setFacets).catch(() => {});
    }, []);

    const update = useCallback(
        (changes, { keepPage = false } = {}) => {
            const next = new URLSearchParams(params);
            Object.entries(changes).forEach(([k, v]) => (v === null || v === undefined || v === "" ? next.delete(k) : next.set(k, v)));
            if (!keepPage) next.delete("page");
            setParams(next);
        },
        [params, setParams]
    );

    const applyBounds = useCallback(
        b => {
            const r = n => n.toFixed(3);
            update({ bbox: [r(b.getWest()), r(b.getSouth()), r(b.getEast()), r(b.getNorth())].join(",") });
            setPendingBounds(null);
        },
        [update]
    );
    const onBoundsChange = useCallback(b => (followMap ? applyBounds(b) : setPendingBounds(b)), [followMap, applyBounds]);

    // The map refits only for a new search, not when it drove the search itself.
    const fitKey = useMemo(() => {
        if (params.get("bbox")) return "bbox";
        const p = new URLSearchParams(params);
        p.delete("page");
        return p.toString();
    }, [params]);

    const q = params.get("q");
    const checkIn = params.get("checkIn");
    const checkOut = params.get("checkOut");
    const guests = params.get("guests");
    const perks = (params.get("perks") || "").split(",").filter(Boolean);
    const filterCount = (params.get("minPrice") || params.get("maxPrice") ? 1 : 0) + perks.length;

    const chips = [
        q && { label: `“${q}”`, clear: { q: null } },
        checkIn && checkOut && { label: `${dayLabel(checkIn)} – ${dayLabel(checkOut)}`, clear: { checkIn: null, checkOut: null } },
        guests && { label: `${guests}+ guests`, clear: { guests: null } },
        (params.get("minPrice") || params.get("maxPrice")) && {
            label: `${money(params.get("minPrice") || facets?.price.min || 0)} – ${money(params.get("maxPrice") || facets?.price.max || 0)}`,
            clear: { minPrice: null, maxPrice: null }
        },
        ...perks.map(p => ({ label: PERKS.find(x => x.id === p)?.label || p, clear: { perks: perks.filter(x => x !== p).join(",") || null } })),
        params.get("bbox") && { label: "Map area", clear: { bbox: null } }
    ].filter(Boolean);

    const items = data?.items || [];

    return (
        <div>
            <div className="sticky top-[8.5rem] z-30 border-b border-slate-200 bg-white md:top-20">
                <div className="page flex items-center gap-6 pt-3">
                    <div className="min-w-0 flex-1">
                        <CategoryBar value={params.get("category")} onChange={c => update({ category: c })} counts={facets?.categories} />
                    </div>
                    <button onClick={() => setFiltersOpen(true)} className="relative mb-2 flex flex-none items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold transition hover:border-slate-900">
                        <SlidersHorizontal className="h-4 w-4" /> <span className="hidden sm:inline">Filters</span>
                        {filterCount > 0 && <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[11px] text-white">{filterCount}</span>}
                    </button>
                </div>
            </div>

            <div className="page grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.82fr)] xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" ref={topRef}>
                <section className={`py-6 ${showMap ? "hidden lg:block" : ""}`} aria-busy={!data || data.loading}>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <h1 className="text-base font-semibold">
                            {data ? (
                                <>
                                    {data.total > 0 ? plural(data.total, "stay") : "No stays"}
                                    {checkIn && checkOut ? ` available ${dayLabel(checkIn)} – ${dayLabel(checkOut)}` : ""}
                                </>
                            ) : (
                                "Searching…"
                            )}
                            {data?.loading && <Spinner className="ml-2 inline h-4 w-4 text-slate-400" />}
                        </h1>
                        <label className="flex items-center gap-2 text-sm text-slate-600">
                            Sort by
                            <select className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-semibold text-slate-900" value={params.get("sort") || "recommended"} onChange={e => update({ sort: e.target.value === "recommended" ? null : e.target.value })}>
                                {SORTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                            </select>
                        </label>
                    </div>

                    {chips.length > 0 && (
                        <div className="mb-6 flex flex-wrap gap-2">
                            {chips.map(c => (
                                <button key={c.label} onClick={() => update(c.clear)} className="flex items-center gap-1.5 rounded-full border border-slate-300 py-1 pl-3 pr-2 text-sm hover:border-slate-900">
                                    {c.label} <X className="h-3.5 w-3.5" aria-label="Remove" />
                                </button>
                            ))}
                            <Link to="/search" className="px-2 py-1 text-sm font-semibold underline">Clear all</Link>
                        </div>
                    )}

                    <ErrorBox className="mb-6">{error}</ErrorBox>

                    {!data ? (
                        <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
                            {Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}
                        </div>
                    ) : items.length === 0 && !error ? (
                        <EmptyState icon={SearchX} title="No exact matches" action={<Link to="/search" className="btn-secondary">Clear all filters</Link>}>
                            Try changing or removing some of your filters, or zoom out on the map.
                        </EmptyState>
                    ) : (
                        <div className={`grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3 transition-opacity ${data.loading ? "opacity-60" : ""}`}>
                            {items.map((p, i) => (
                                <PlaceCard key={p._id} place={p} onHover={setHovered} priority={i < 3} nights={p.stay?.nights} total={p.stay?.total} linkSearch={checkIn && checkOut ? `?checkIn=${checkIn}&checkOut=${checkOut}` : ""} />
                            ))}
                        </div>
                    )}

                    {data && (
                        <Pagination
                            page={data.page}
                            pages={data.pages}
                            onChange={p => {
                                update({ page: p > 1 ? p : null }, { keepPage: true });
                                topRef.current?.scrollIntoView({ behavior: "smooth" });
                            }}
                        />
                    )}
                </section>

                <aside className={`${showMap ? "block" : "hidden"} -mx-4 sm:-mx-6 lg:mx-0 lg:block`}>
                    <div className="sticky top-[13rem] h-[calc(100vh-13rem)] md:top-[9.5rem] md:h-[calc(100vh-9.5rem)] lg:py-6">
                        <div className="relative h-full overflow-hidden lg:rounded-2xl lg:border lg:border-slate-200">
                            <Suspense fallback={<div className="h-full animate-pulse bg-slate-100" />}>
                                <SearchMap places={items} activeId={hovered} fitKey={fitKey} onBoundsChange={onBoundsChange} />
                            </Suspense>
                            <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center">
                                {pendingBounds && !followMap ? (
                                    <button onClick={() => applyBounds(pendingBounds)} className="pointer-events-auto rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-lg">
                                        Search this area
                                    </button>
                                ) : (
                                    <label className="pointer-events-auto flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold shadow-lg">
                                        <input type="checkbox" checked={followMap} onChange={e => setFollowMap(e.target.checked)} className="h-4 w-4 accent-slate-900" />
                                        Search as I move the map
                                    </label>
                                )}
                            </div>
                        </div>
                    </div>
                </aside>
            </div>

            <button
                onClick={() => setShowMap(m => !m)}
                className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-xl transition hover:scale-105 lg:hidden"
            >
                {showMap ? <><List className="h-4 w-4" /> Show list</> : <><MapIcon className="h-4 w-4" /> Show map</>}
            </button>

            <FiltersDialog open={filtersOpen} onClose={() => setFiltersOpen(false)} params={params} setParams={setParams} facets={facets} />
        </div>
    );
}
