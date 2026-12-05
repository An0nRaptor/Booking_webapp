import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Link } from "react-router-dom";
import { latLng, money, moneyShort, thumb } from "../lib.js";
import { RatingBadge } from "./ui.jsx";

// OpenStreetMap's free tiles (attribution required), as in the Memories app.
const TILES = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const INDIA = [22.5, 79];

// Price pill pins; the hovered/active one turns dark and comes to the front.
const priceIcon = (price, active) =>
    L.divIcon({
        className: "price-pin",
        html: `<span class="price-pin__label${active ? " is-active" : ""}">${moneyShort(price)}</span>`,
        iconSize: null
    });

const homeIcon = L.divIcon({
    className: "price-pin",
    html: '<span class="home-pin"><svg viewBox="0 0 24 24" width="18" height="18" fill="#fff" aria-hidden="true"><path d="M12 3 2 12h3v8h5v-6h4v6h5v-8h3z"/></svg></span>',
    iconSize: null
});

// Moves made by code set this flag so BoundsWatcher ignores them.
function quietly(map, move) {
    map._quietMove = true;
    move();
    map._quietMove = false;
}

// Refits to the results only when `fitKey` changes (a new search), never
// because the user panned and the results followed.
function FitToPlaces({ points, fitKey }) {
    const map = useMap();
    const last = useRef(null);
    useEffect(() => {
        if (fitKey === last.current) return;
        last.current = fitKey;
        quietly(map, () => {
            if (points.length === 1) map.setView(points[0], Math.max(map.getZoom(), 11), { animate: false });
            else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 11, animate: false });
        });
    }, [map, points, fitKey]);
    return null;
}

// Leaflet measures its box once; re-measure when it's shown or resized
// (e.g. the phone list/map toggle).
function AutoResize() {
    const map = useMap();
    useEffect(() => {
        const ro = new ResizeObserver(() => quietly(map, () => map.invalidateSize({ animate: false })));
        ro.observe(map.getContainer());
        return () => ro.disconnect();
    }, [map]);
    return null;
}

function BoundsWatcher({ onMove }) {
    const map = useMapEvents({
        moveend: () => !map._quietMove && onMove(map.getBounds())
    });
    return null;
}

const clusterIcon = (count, from, active) =>
    L.divIcon({
        className: "price-pin",
        html: `<span class="price-pin__label price-pin__label--cluster${active ? " is-active" : ""}">${count} stays · from ${moneyShort(from)}</span>`,
        iconSize: null
    });

// Pins closer than this on screen merge into one "N stays" pin.
const CLUSTER_PX = 56;

function PlacePopup({ p }) {
    return (
        <Popup closeButton={false} minWidth={240} maxWidth={240}>
            <Link to={`/place/${p._id}`} className="block !text-slate-900 no-underline">
                {p.photos?.[0] && <img src={thumb(p.photos[0])} alt="" className="mb-2 aspect-[4/3] w-full rounded-xl object-cover" />}
                <span className="flex items-start justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{p.address}</span>
                    <RatingBadge rating={p.rating} className="flex-none" />
                </span>
                <span className="block truncate text-xs text-slate-500">{p.title}</span>
                <span className="mt-1 block text-sm">
                    <b>{money(p.price)}</b> night
                </span>
            </Link>
        </Popup>
    );
}

// Greedy screen-space clustering, recomputed on every zoom. Clicking a
// cluster zooms in to its stays.
function PricePins({ places, activeId }) {
    const map = useMap();
    const [zoom, setZoom] = useState(map.getZoom());
    useMapEvents({ zoomend: () => setZoom(map.getZoom()) });

    const groups = useMemo(() => {
        const out = [];
        for (const p of places) {
            const at = latLng(p);
            if (!at) continue;
            const px = map.project(at, zoom);
            const near = out.find(g => g.px.distanceTo(px) < CLUSTER_PX);
            if (near) near.items.push(p);
            else out.push({ px, at, items: [p] });
        }
        return out;
    }, [places, zoom, map]);

    return groups.map(g => {
        if (g.items.length === 1) {
            const p = g.items[0];
            const active = p._id === activeId;
            return (
                <Marker key={p._id} position={g.at} icon={priceIcon(p.price, active)} zIndexOffset={active ? 1000 : 0} title={p.title}>
                    <PlacePopup p={p} />
                </Marker>
            );
        }
        const active = g.items.some(p => p._id === activeId);
        const from = Math.min(...g.items.map(p => p.price));
        return (
            <Marker
                key={g.items.map(p => p._id).join()}
                position={g.at}
                icon={clusterIcon(g.items.length, from, active)}
                zIndexOffset={active ? 1000 : 500}
                title={`${g.items.length} stays, click to zoom in`}
                eventHandlers={{ click: () => map.fitBounds(L.latLngBounds(g.items.map(latLng)), { padding: [60, 60], maxZoom: 13 }) }}
            />
        );
    });
}

function ClickToPick({ onPick }) {
    useMapEvents({ click: e => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
    return null;
}

/**
 * places: search results ({ _id, title, price, location, photos, rating }).
 * activeId: highlighted pin (e.g. the hovered card).
 * fitKey: changes when the search changes, so the map refits to it.
 * onBoundsChange(bounds): called after the user pans or zooms.
 * single: one place with a home pin (listing page).
 * picked/onPick: location-picker mode.
 */
export default function SearchMap({ places = [], activeId, fitKey, onBoundsChange, single = false, picked, onPick, className = "" }) {
    const points = useMemo(() => {
        if (onPick) return picked ? [[picked.lat, picked.lng]] : [];
        return places.map(latLng).filter(Boolean);
    }, [places, picked, onPick]);
    const key = fitKey ?? (onPick ? (picked ? `${picked.lat},${picked.lng}` : "none") : places.map(p => p._id).join(","));

    return (
        <div className={`travel-map h-full w-full ${onPick ? "cursor-crosshair" : ""} ${className}`}>
            <MapContainer center={points[0] || INDIA} zoom={points.length ? 11 : 4} scrollWheelZoom={!single && !onPick} worldCopyJump className="h-full w-full">
                <TileLayer url={TILES} attribution={ATTRIBUTION} />
                <AutoResize />
                <FitToPlaces points={points} fitKey={key} />
                {onBoundsChange && <BoundsWatcher onMove={onBoundsChange} />}
                {onPick && <ClickToPick onPick={onPick} />}
                {onPick && picked && <Marker position={[picked.lat, picked.lng]} icon={homeIcon} />}
                {single && places.map(p => latLng(p) && <Marker key={p._id} position={latLng(p)} icon={homeIcon} title={p.title} />)}
                {!single && !onPick && <PricePins places={places} activeId={activeId} />}
            </MapContainer>
        </div>
    );
}
