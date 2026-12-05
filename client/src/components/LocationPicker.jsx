import { lazy, Suspense, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import { ErrorBox, Spinner } from "./ui.jsx";

const SearchMap = lazy(() => import("./SearchMap.jsx"));

// OpenStreetMap's free geocoder (same as the Memories app). Its usage policy
// allows searching on demand, not as-you-type, so it runs on Enter / click.
async function geocode(q) {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    Object.entries({ format: "jsonv2", limit: "5", q, countrycodes: "in", "accept-language": "en" }).forEach(([k, v]) => url.searchParams.set(k, v));
    const res = await fetch(url);
    if (!res.ok) throw new Error("Place search isn't available right now. Click the map instead.");
    return (await res.json()).map(r => ({ id: r.place_id, label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) }));
}

/** value: { lat, lng } or null. `hint` seeds the search box (the address). */
export default function LocationPicker({ value, onChange, hint = "" }) {
    const [query, setQuery] = useState("");
    const [results, setResults] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const search = async () => {
        const q = (query || hint).trim();
        if (!q) return;
        setBusy(true);
        setError("");
        try {
            const found = await geocode(q);
            setResults(found);
            if (!found.length) setError("No places found. Try another name, or click the map.");
        } catch (err) {
            setError(err.message);
        }
        setBusy(false);
    };

    return (
        <div className="space-y-3">
            <div className="flex gap-2">
                <input
                    className="input"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder={hint ? `Search “${hint}”` : "Search a town or area"}
                    onKeyDown={e => {
                        if (e.key === "Enter") {
                            e.preventDefault();
                            search();
                        }
                    }}
                />
                <button type="button" onClick={search} className="btn-secondary flex-none" disabled={busy}>
                    {busy ? <Spinner className="h-4 w-4" /> : <Search className="h-4 w-4" />} Find
                </button>
            </div>
            {results?.length > 0 && (
                <ul className="overflow-hidden rounded-xl border border-slate-200">
                    {results.map(r => (
                        <li key={r.id}>
                            <button
                                type="button"
                                onClick={() => {
                                    onChange({ lat: r.lat, lng: r.lng });
                                    setResults(null);
                                }}
                                className="flex w-full items-start gap-2 px-4 py-2.5 text-left text-sm hover:bg-slate-50"
                            >
                                <MapPin className="mt-0.5 h-4 w-4 flex-none text-slate-400" /> {r.label}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <ErrorBox>{error}</ErrorBox>
            <div className="h-64 overflow-hidden rounded-2xl border border-slate-200">
                <Suspense fallback={<div className="h-full animate-pulse bg-slate-100" />}>
                    <SearchMap picked={value} onPick={onChange} />
                </Suspense>
            </div>
            <p className="flex items-center justify-between text-xs text-slate-500">
                <span>{value ? `Pinned at ${value.lat.toFixed(4)}, ${value.lng.toFixed(4)}. Click the map to move it.` : "Click the map to drop a pin."}</span>
                {value && (
                    <button type="button" onClick={() => onChange(null)} className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:underline">
                        <X className="h-3 w-3" /> Remove pin
                    </button>
                )}
            </p>
        </div>
    );
}
