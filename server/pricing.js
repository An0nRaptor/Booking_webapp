// Nightly pricing shared by search, availability and booking. The client has
// a copy in client/src/lib.js for the live quote; the server stays the
// source of truth for what a booking costs.
export const DAY = 24 * 60 * 60 * 1000;

export const dayKey = d => new Date(d).toISOString().slice(0, 10);

// "2026-12-24" or a Date -> that day at UTC midnight, or null if invalid.
export function utcDay(value) {
    if (value === undefined || value === null || value === "") return null;
    const d = new Date(value);
    if (isNaN(d)) return null;
    d.setUTCHours(0, 0, 0, 0);
    return d;
}

export const isWeekendNight = d => [5, 6].includes(new Date(d).getUTCDay());

export function nightlyRates(place, checkIn, checkOut) {
    const overrides = new Map((place.calendar || []).filter(c => c.price).map(c => [dayKey(c.date), c.price]));
    const nights = [];
    for (let t = +checkIn; t < +checkOut; t += DAY) {
        const key = dayKey(t);
        const base = isWeekendNight(t) && place.weekendPrice ? place.weekendPrice : place.price;
        nights.push({ date: key, price: overrides.get(key) ?? base });
    }
    return nights;
}

export function quote(place, checkIn, checkOut) {
    const nights = nightlyRates(place, checkIn, checkOut);
    const nightsTotal = nights.reduce((sum, n) => sum + n.price, 0);
    const cleaningFee = nights.length ? place.cleaningFee || 0 : 0;
    return { nights, nightsTotal, cleaningFee, total: nightsTotal + cleaningFee };
}

export const blockedKeys = place =>
    new Set((place.calendar || []).filter(c => c.blocked).map(c => dayKey(c.date)));
