import { Router } from "express";
import Place from "../models/Place.js";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import { requireAuth, route } from "../lib.js";
import { DAY, dayKey, utcDay } from "../pricing.js";

const router = Router();
router.use("/host", requireAuth);

const monthKey = d => dayKey(d).slice(0, 7);

// Nights of a stay that fall inside [from, to).
const nightsWithin = (b, from, to) =>
    Math.max(0, Math.round((Math.min(+b.checkOut, +to) - Math.max(+b.checkIn, +from)) / DAY));

router.get("/host/overview", route(async (req, res) => {
    const places = await Place.find({ owner: req.userId }, "title photos price rating calendar").lean();
    const ids = places.map(p => p._id);
    const [bookings, reviews] = await Promise.all([
        Booking.find({ place: { $in: ids } }, "place user name checkIn checkOut numberOfGuests price").sort({ checkIn: 1 }).lean(),
        Review.find({ place: { $in: ids } }, "place author overall comment hostReply createdAt")
            .sort({ createdAt: -1 })
            .limit(5)
            .populate("author", "name")
            .lean()
    ]);

    const now = new Date();
    const today = utcDay(now);
    const in30 = new Date(+today + 30 * DAY);

    // Earnings by the month a stay starts: the last 6 months and the next 3.
    const months = [];
    for (let i = -5; i <= 3; i++) {
        const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + i, 1));
        months.push({ month: monthKey(d), earned: 0, upcoming: 0 });
    }
    const byMonth = new Map(months.map(m => [m.month, m]));
    let earned = 0;
    let upcoming = 0;
    for (const b of bookings) {
        const done = b.checkOut <= now;
        if (done) earned += b.price;
        else upcoming += b.price;
        const m = byMonth.get(monthKey(b.checkIn));
        if (m) m[done ? "earned" : "upcoming"] += b.price;
    }

    // Occupancy over the next 30 days, counting only nights open for booking.
    const listings = places.map(p => {
        const mine = bookings.filter(b => String(b.place) === String(p._id));
        const blocked = (p.calendar || []).filter(c => c.blocked && c.date >= today && c.date < in30).length;
        const bookedNights = mine.reduce((s, b) => s + nightsWithin(b, today, in30), 0);
        const open = 30 - blocked;
        return {
            _id: p._id,
            title: p.title,
            photo: p.photos?.[0],
            price: p.price,
            rating: { avg: p.rating?.avg || 0, count: p.rating?.count || 0 },
            bookings: mine.length,
            earned: mine.filter(b => b.checkOut <= now).reduce((s, b) => s + b.price, 0),
            bookedNights,
            openNights: open,
            occupancy: open > 0 ? Math.round((bookedNights / open) * 100) : 0
        };
    });
    const openTotal = listings.reduce((s, l) => s + l.openNights, 0);
    const bookedTotal = listings.reduce((s, l) => s + l.bookedNights, 0);
    const rated = places.filter(p => p.rating?.count);
    const ratingCount = rated.reduce((s, p) => s + p.rating.count, 0);
    const titles = new Map(places.map(p => [String(p._id), p.title]));

    res.json({
        totals: {
            listings: places.length,
            bookings: bookings.length,
            earned,
            upcoming,
            occupancy30: openTotal ? Math.round((bookedTotal / openTotal) * 100) : 0,
            rating: ratingCount ? Math.round((rated.reduce((s, p) => s + p.rating.avg * p.rating.count, 0) / ratingCount) * 100) / 100 : 0,
            reviews: ratingCount
        },
        months,
        listings,
        upcomingStays: bookings
            .filter(b => b.checkOut > now)
            .slice(0, 6)
            .map(b => ({ ...b, placeTitle: titles.get(String(b.place)) })),
        reviews: reviews.map(r => ({ ...r, placeTitle: titles.get(String(r.place)) }))
    });
}));

// Reservations on your places. when = upcoming | past | all
router.get("/host/reservations", route(async (req, res) => {
    const ids = await Place.distinct("_id", { owner: req.userId });
    const filter = { place: { $in: ids } };
    const now = new Date();
    if (req.query.when === "upcoming") filter.checkOut = { $gt: now };
    if (req.query.when === "past") filter.checkOut = { $lte: now };
    const bookings = await Booking.find(filter, "place name numberOfGuests checkIn checkOut price createdAt")
        .sort({ checkIn: req.query.when === "past" ? -1 : 1 })
        .limit(200)
        .populate("place", "title photos")
        .lean();
    res.json(bookings);
}));

export default router;
