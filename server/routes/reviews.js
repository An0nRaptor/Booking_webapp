import { Router } from "express";
import Place from "../models/Place.js";
import Booking from "../models/Booking.js";
import Review, { ASPECTS } from "../models/Review.js";
import { HttpError, assertId, requireAuth, route, sameId } from "../lib.js";
import { refreshRating } from "../ratings.js";

const router = Router();
const PAGE_SIZE = 6;

router.get("/places/:id/reviews", route(async (req, res) => {
    assertId(req.params.id, "Place");
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const [items, total] = await Promise.all([
        Review.find({ place: req.params.id }, "-booking")
            .sort({ createdAt: -1 })
            .skip((page - 1) * PAGE_SIZE)
            .limit(PAGE_SIZE)
            .populate("author", "name createdAt")
            .lean(),
        Review.countDocuments({ place: req.params.id })
    ]);
    res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) });
}));

// Guests review a stay once it has ended.
router.post("/bookings/:id/review", requireAuth, route(async (req, res) => {
    assertId(req.params.id, "Booking");
    const booking = await Booking.findOne({ _id: req.params.id, user: req.userId });
    if (!booking) throw new HttpError(404, "Booking not found.");
    if (booking.checkOut > new Date()) throw new HttpError(400, "You can review a stay after checkout.");
    if (!(await Place.exists({ _id: booking.place }))) throw new HttpError(404, "This place was removed.");
    if (await Review.exists({ booking: booking._id })) throw new HttpError(409, "You've already reviewed this stay.");

    const ratings = {};
    for (const a of ASPECTS) {
        const n = parseInt(req.body.ratings?.[a], 10);
        if (!(n >= 1 && n <= 5)) throw new HttpError(400, "Please rate every category from 1 to 5 stars.");
        ratings[a] = n;
    }
    const comment = String(req.body.comment || "").trim();
    if (comment.length < 10) throw new HttpError(400, "Please write at least a sentence about your stay.");

    const overall = Math.round((ASPECTS.reduce((s, a) => s + ratings[a], 0) / ASPECTS.length) * 10) / 10;
    const review = await Review.create({
        place: booking.place,
        booking: booking._id,
        author: req.userId,
        ratings,
        overall,
        comment: comment.slice(0, 2000)
    });
    await refreshRating(booking.place);
    res.status(201).json(review);
}));

router.delete("/reviews/:id", requireAuth, route(async (req, res) => {
    assertId(req.params.id, "Review");
    const review = await Review.findOne({ _id: req.params.id, author: req.userId });
    if (!review) throw new HttpError(404, "Review not found.");
    await review.deleteOne();
    await refreshRating(review.place);
    res.status(204).end();
}));

// The host answers a review publicly (once; sending again edits it).
router.put("/reviews/:id/reply", requireAuth, route(async (req, res) => {
    assertId(req.params.id, "Review");
    const review = await Review.findById(req.params.id);
    if (!review) throw new HttpError(404, "Review not found.");
    const place = await Place.findById(review.place, "owner");
    if (!place || !sameId(place.owner, req.userId)) throw new HttpError(403, "Only the host can reply to this review.");
    const text = String(req.body.text || "").trim();
    if (!text) throw new HttpError(400, "Please write a reply.");
    review.hostReply = { text: text.slice(0, 1000), at: new Date() };
    await review.save();
    res.json(review);
}));

export default router;
