import { Router } from "express";
import Place, { CATEGORIES, PERKS } from "../models/Place.js";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import Message from "../models/Message.js";
import Wishlist from "../models/Wishlist.js";
import { HttpError, assertId, escapeRegex, requireAuth, route, sameId } from "../lib.js";
import { DAY, dayKey, nightlyRates, quote, utcDay } from "../pricing.js";

const router = Router();

// Fields a search result card needs; keeps the calendar and long text out.
export const CARD_FIELDS = "title address category location photos price weekendPrice maxGuests perks rating.avg rating.count createdAt";

const SORTS = {
    recommended: { "rating.score": -1, createdAt: -1 },
    price_asc: { price: 1, createdAt: -1 },
    price_desc: { price: -1, createdAt: -1 },
    rating: { "rating.avg": -1, "rating.count": -1 },
    newest: { createdAt: -1 }
};
const PAGE_SIZE = 12;

const toNumber = v => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};

// ---------- Search ----------
// GET /api/places?q&guests&checkIn&checkOut&minPrice&maxPrice&perks=wifi,pool
//   &category&bbox=west,south,east,north&sort&page
router.get("/places", route(async (req, res) => {
    const filter = { unlisted: { $ne: true } };
    const q = String(req.query.q || "").trim().slice(0, 80);
    if (q) {
        const re = new RegExp(escapeRegex(q), "i");
        filter.$or = [{ title: re }, { address: re }];
    }
    const guests = parseInt(req.query.guests, 10);
    if (guests > 0) filter.maxGuests = { $gte: guests };

    const minPrice = toNumber(req.query.minPrice);
    const maxPrice = toNumber(req.query.maxPrice);
    if (minPrice || maxPrice) {
        filter.price = {};
        if (minPrice) filter.price.$gte = minPrice;
        if (maxPrice) filter.price.$lte = maxPrice;
    }

    const perks = String(req.query.perks || "").split(",").filter(p => PERKS.includes(p));
    if (perks.length) filter.perks = { $all: perks };
    if (CATEGORIES.includes(req.query.category)) filter.category = req.query.category;

    const bbox = String(req.query.bbox || "").split(",").map(Number);
    // A polygon (not $box) so it works with GeoJSON points; skipped when the
    // map is zoomed out past half the globe, where a polygon is ambiguous.
    if (bbox.length === 4 && bbox.every(Number.isFinite) && bbox[2] - bbox[0] < 180) {
        const [west, south, east, north] = bbox;
        const ring = [[west, south], [east, south], [east, north], [west, north], [west, south]];
        filter.location = { $geoWithin: { $geometry: { type: "Polygon", coordinates: [ring] } } };
    }

    // Only places free for every night of the stay.
    const checkIn = utcDay(req.query.checkIn);
    const checkOut = utcDay(req.query.checkOut);
    const withDates = Boolean(checkIn && checkOut && checkOut > checkIn && (checkOut - checkIn) / DAY <= 60);
    if (withDates) {
        const busy = await Booking.distinct("place", { checkIn: { $lt: checkOut }, checkOut: { $gt: checkIn } });
        if (busy.length) filter._id = { $nin: busy };
        filter.calendar = { $not: { $elemMatch: { blocked: true, date: { $gte: checkIn, $lt: checkOut } } } };
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const sort = SORTS[req.query.sort] || SORTS.recommended;
    // With dates, each card shows the real total for the stay, so the
    // nightly calendar and fees come along (and are dropped from the reply).
    const fields = withDates ? `${CARD_FIELDS} cleaningFee calendar` : CARD_FIELDS;
    const [items, total] = await Promise.all([
        Place.find(filter, fields)
            .slice("photos", 5)
            .sort(sort)
            .skip((page - 1) * PAGE_SIZE)
            .limit(PAGE_SIZE)
            .lean(),
        Place.countDocuments(filter)
    ]);
    if (withDates) {
        for (const p of items) {
            const q = quote(p, checkIn, checkOut);
            p.stay = { nights: q.nights.length, total: q.total };
            delete p.calendar;
            delete p.cleaningFee;
        }
    }
    res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), pageSize: PAGE_SIZE });
}));

// Price bounds and per-category counts for the filter UI.
router.get("/places/facets", route(async (_req, res) => {
    const [facets] = await Place.aggregate([
        { $match: { unlisted: { $ne: true } } },
        {
            $facet: {
                price: [{ $group: { _id: null, min: { $min: "$price" }, max: { $max: "$price" }, prices: { $push: "$price" } } }],
                categories: [{ $group: { _id: "$category", count: { $sum: 1 } } }]
            }
        }
    ]);
    const price = facets.price[0] || { min: 0, max: 0, prices: [] };
    res.set("Cache-Control", "public, max-age=300");
    res.json({
        price: { min: price.min, max: price.max, prices: price.prices },
        categories: Object.fromEntries(facets.categories.map(c => [c._id, c.count]))
    });
}));

router.get("/places/:id", route(async (req, res) => {
    assertId(req.params.id, "Place");
    const place = await Place.findById(req.params.id, "-calendar").populate("owner", "name createdAt").lean();
    if (!place) throw new HttpError(404, "Place not found.");
    res.json(place);
}));

// What the booking calendar needs: taken nights and each night's price for
// the next year, so the client can grey out days and quote live.
router.get("/places/:id/availability", route(async (req, res) => {
    assertId(req.params.id, "Place");
    const place = await Place.findById(req.params.id, "price weekendPrice cleaningFee calendar").lean();
    if (!place) throw new HttpError(404, "Place not found.");
    const today = utcDay(new Date());
    const bookings = await Booking.find(
        { place: place._id, checkOut: { $gt: today } },
        { checkIn: 1, checkOut: 1, _id: 0 }
    ).sort({ checkIn: 1 }).lean();
    const future = (place.calendar || []).filter(c => c.date >= today);
    res.json({
        price: place.price,
        weekendPrice: place.weekendPrice || null,
        cleaningFee: place.cleaningFee || 0,
        booked: bookings.map(b => ({ checkIn: dayKey(b.checkIn), checkOut: dayKey(b.checkOut) })),
        blocked: future.filter(c => c.blocked).map(c => dayKey(c.date)),
        prices: Object.fromEntries(future.filter(c => c.price).map(c => [dayKey(c.date), c.price]))
    });
}));

// ---------- Hosting ----------

function placeFields(body) {
    const toHour = v => Math.min(23, Math.max(0, parseInt(v, 10) || 0));
    const fields = {
        title: String(body.title || "").trim().slice(0, 120),
        address: String(body.address || "").trim().slice(0, 160),
        category: CATEGORIES.includes(body.category) ? body.category : "city",
        photos: Array.isArray(body.photos) ? body.photos.filter(p => typeof p === "string").slice(0, 30) : [],
        description: String(body.description || "").slice(0, 5000),
        perks: Array.isArray(body.perks) ? body.perks.filter(p => PERKS.includes(p)) : [],
        extraInfo: String(body.extraInfo || "").slice(0, 2000),
        checkIn: toHour(body.checkIn ?? 14),
        checkOut: toHour(body.checkOut ?? 11),
        maxGuests: Math.min(30, Math.max(1, parseInt(body.maxGuests, 10) || 1)),
        price: Math.max(1, Math.round(Number(body.price) || 0)),
        weekendPrice: Number(body.weekendPrice) >= 1 ? Math.round(Number(body.weekendPrice)) : undefined,
        cleaningFee: Math.max(0, Math.round(Number(body.cleaningFee) || 0))
    };
    const lat = toNumber(body.lat ?? body.location?.coordinates?.[1]);
    const lng = toNumber(body.lng ?? body.location?.coordinates?.[0]);
    fields.location =
        lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
            ? { type: "Point", coordinates: [lng, lat] }
            : undefined;
    if (!fields.title || !fields.address) throw new HttpError(400, "Title and address are required.");
    if (!body.price || Number(body.price) < 1) throw new HttpError(400, "Please set a nightly price.");
    return fields;
}

router.get("/user-places", requireAuth, route(async (req, res) => {
    res.json(await Place.find({ owner: req.userId }, "-calendar").sort({ createdAt: -1 }).lean());
}));

router.post("/places", requireAuth, route(async (req, res) => {
    const place = await Place.create({ ...placeFields(req.body), owner: req.userId });
    res.status(201).json(place);
}));

export async function ownedPlace(req, projection) {
    assertId(req.params.id, "Place");
    const place = await Place.findById(req.params.id, projection);
    if (!place) throw new HttpError(404, "Place not found.");
    if (!sameId(place.owner, req.userId)) throw new HttpError(403, "You can only change your own places.");
    return place;
}

router.put("/places/:id", requireAuth, route(async (req, res) => {
    const place = await ownedPlace(req);
    const fields = placeFields(req.body);
    place.set(fields);
    if (!fields.weekendPrice) place.weekendPrice = undefined;
    if (!fields.location) place.location = undefined;
    await place.save();
    res.json(place);
}));

router.delete("/places/:id", requireAuth, route(async (req, res) => {
    const place = await ownedPlace(req);
    if (await Booking.exists({ place: place._id, checkOut: { $gte: new Date() } })) {
        throw new HttpError(409, "This place has upcoming bookings and can't be deleted.");
    }
    const bookingIds = await Booking.distinct("_id", { place: place._id });
    await Promise.all([
        Review.deleteMany({ place: place._id }),
        Message.deleteMany({ booking: { $in: bookingIds } }),
        Wishlist.updateMany({ places: place._id }, { $pull: { places: place._id } })
    ]);
    await place.deleteOne();
    res.status(204).end();
}));

// Host calendar for one listing: settings + bookings for a window of months.
router.get("/places/:id/calendar", requireAuth, route(async (req, res) => {
    const place = await ownedPlace(req, "owner title price weekendPrice cleaningFee calendar photos");
    const from = utcDay(req.query.from) || utcDay(new Date());
    from.setUTCDate(1);
    const months = Math.min(12, Math.max(1, parseInt(req.query.months, 10) || 2));
    const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
    const bookings = await Booking.find(
        { place: place._id, checkIn: { $lt: to }, checkOut: { $gt: from } },
        "checkIn checkOut name numberOfGuests price user"
    ).sort({ checkIn: 1 }).lean();
    res.json({
        place: {
            _id: place._id,
            title: place.title,
            photo: place.photos?.[0],
            price: place.price,
            weekendPrice: place.weekendPrice || null,
            cleaningFee: place.cleaningFee || 0
        },
        from: dayKey(from),
        to: dayKey(to),
        days: place.calendar
            .filter(c => c.date >= from && c.date < to)
            .map(c => ({ date: dayKey(c.date), price: c.price || null, blocked: c.blocked })),
        // Each night's resulting price, so the grid shows exactly what guests pay.
        rates: nightlyRates(place, from, to),
        bookings: bookings.map(b => ({ ...b, checkIn: dayKey(b.checkIn), checkOut: dayKey(b.checkOut) }))
    });
}));

// Bulk edit nights from..to (inclusive): block/unblock and/or set a price
// (price null resets to the default).
router.put("/places/:id/calendar", requireAuth, route(async (req, res) => {
    const place = await ownedPlace(req);
    const from = utcDay(req.body.from);
    const to = utcDay(req.body.to || req.body.from);
    if (!from || !to || to < from) throw new HttpError(400, "Please choose the nights to change.");
    if ((to - from) / DAY > 366) throw new HttpError(400, "Change up to a year at a time.");
    if (from < utcDay(new Date())) throw new HttpError(400, "Past nights can't be changed.");

    const setBlocked = typeof req.body.blocked === "boolean" ? req.body.blocked : undefined;
    const hasPrice = "price" in req.body;
    const price = req.body.price === null || req.body.price === "" ? null : Math.round(Number(req.body.price));
    if (hasPrice && price !== null && !(price >= 1)) throw new HttpError(400, "Please enter a valid nightly price.");
    if (setBlocked === undefined && !hasPrice) throw new HttpError(400, "Nothing to change.");

    if (setBlocked) {
        const end = new Date(+to + DAY);
        if (await Booking.exists({ place: place._id, checkIn: { $lt: end }, checkOut: { $gt: from } })) {
            throw new HttpError(409, "Some of those nights are already booked, so they can't be blocked.");
        }
    }

    const byKey = new Map(place.calendar.map(c => [dayKey(c.date), c]));
    for (let t = +from; t <= +to; t += DAY) {
        const key = dayKey(t);
        const day = byKey.get(key) || { date: new Date(t), blocked: false };
        if (setBlocked !== undefined) day.blocked = setBlocked;
        if (hasPrice) day.price = price ?? undefined;
        byKey.set(key, day);
    }
    // Keep only days that still differ from the defaults, and none in the past.
    const today = utcDay(new Date());
    place.calendar = [...byKey.values()]
        .filter(c => c.date >= today && (c.blocked || c.price))
        .sort((a, b) => a.date - b.date)
        .map(c => ({ date: c.date, price: c.price || undefined, blocked: Boolean(c.blocked) }));
    await place.save();
    res.json({ ok: true });
}));

export default router;
