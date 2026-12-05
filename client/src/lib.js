import { Wifi, Car, Tv, PawPrint, CookingPot, Waves, Snowflake, Laptop, Palmtree, Mountain, Building2, Trees, Sailboat } from "lucide-react";

export const PERKS = [
    { id: "wifi", label: "Wi-Fi", icon: Wifi },
    { id: "parking", label: "Free parking", icon: Car },
    { id: "tv", label: "TV", icon: Tv },
    { id: "pets", label: "Pets allowed", icon: PawPrint },
    { id: "kitchen", label: "Kitchen", icon: CookingPot },
    { id: "pool", label: "Pool", icon: Waves },
    { id: "ac", label: "Air conditioning", icon: Snowflake },
    { id: "workspace", label: "Workspace", icon: Laptop }
];

export const CATEGORIES = [
    { id: "beach", label: "Beach", icon: Palmtree },
    { id: "mountains", label: "Mountains", icon: Mountain },
    { id: "city", label: "City", icon: Building2 },
    { id: "countryside", label: "Countryside", icon: Trees },
    { id: "waterfront", label: "Waterfront", icon: Sailboat }
];

export const ASPECTS = [
    { id: "cleanliness", label: "Cleanliness" },
    { id: "accuracy", label: "Accuracy" },
    { id: "communication", label: "Communication" },
    { id: "location", label: "Location" },
    { id: "value", label: "Value" }
];

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const money = n => inr.format(n || 0);
// ₹18.5k style, for map pins and chart axes.
export const moneyShort = n => {
    if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(n % 100000 ? 1 : 0)}L`;
    if (Math.abs(n) >= 1000) return `₹${(n / 1000).toFixed(n % 1000 && n < 10000 ? 1 : 0)}k`;
    return money(n);
};

export const formatDate = (d, opts) =>
    new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", ...opts });

export const hour = h => {
    const n = Number(h) || 0;
    const suffix = n >= 12 ? "PM" : "AM";
    return `${n % 12 || 12}:00 ${suffix}`;
};

export function timeAgo(d) {
    const s = Math.round((Date.now() - new Date(d)) / 1000);
    const units = [
        ["year", 31536000],
        ["month", 2592000],
        ["week", 604800],
        ["day", 86400],
        ["hour", 3600],
        ["minute", 60]
    ];
    for (const [unit, secs] of units) {
        const n = Math.floor(s / secs);
        if (n >= 1) return `${n} ${unit}${n > 1 ? "s" : ""} ago`;
    }
    return "just now";
}

export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

// ---------- Days as "YYYY-MM-DD" strings (UTC), the same as the API ----------

const DAY = 86400000;

// Today in the visitor's time zone, as a day key.
export const todayISO = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
};

export const addDaysISO = (iso, n) => {
    const d = new Date(iso);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};

// Date input values (YYYY-MM-DD) → whole nights between them.
export function nightsBetween(checkIn, checkOut) {
    if (!checkIn || !checkOut) return 0;
    const ms = new Date(checkOut) - new Date(checkIn);
    return ms > 0 ? Math.round(ms / DAY) : 0;
}

export const isoDay = d => new Date(d).toISOString().slice(0, 10);
export const dayLabel = (iso, opts) =>
    new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC", ...opts });
export const isWeekendNight = iso => [5, 6].includes(new Date(iso).getUTCDay());

// Mirrors server/pricing.js so the booking widget can quote live.
// rules = { price, weekendPrice, cleaningFee, prices: { "YYYY-MM-DD": n } }
export function nightPrice(rules, iso) {
    if (rules.prices?.[iso]) return rules.prices[iso];
    return isWeekendNight(iso) && rules.weekendPrice ? rules.weekendPrice : rules.price;
}

export function quote(rules, checkIn, checkOut) {
    const nights = [];
    for (let d = checkIn; d && checkOut && d < checkOut; d = addDaysISO(d, 1)) nights.push({ date: d, price: nightPrice(rules, d) });
    const nightsTotal = nights.reduce((s, n) => s + n.price, 0);
    const cleaningFee = nights.length ? rules.cleaningFee || 0 : 0;
    return { nights, nightsTotal, cleaningFee, total: nightsTotal + cleaningFee };
}

// ---------- Photos ----------

// Card-size copy for photos we host; outside links are used as they are.
export const thumb = url => (url?.startsWith("/api/photos/") ? `${url}/thumb` : url);

// Shrink photos in the browser before upload: keeps each request well
// under the serverless body limit and makes pages load faster.
export async function compressImage(file, maxSide = 1600, quality = 0.82) {
    if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
    try {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", quality));
        if (!blob || (scale === 1 && blob.size >= file.size)) return file;
        return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    } catch {
        return file;
    }
}

// A place's GeoJSON point as Leaflet's [lat, lng].
export const latLng = place =>
    place?.location?.coordinates?.length === 2 ? [place.location.coordinates[1], place.location.coordinates[0]] : null;
