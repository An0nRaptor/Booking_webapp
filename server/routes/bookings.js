import { Router } from "express";
import Place from "../models/Place.js";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import Message from "../models/Message.js";
import { HttpError, assertId, requireAuth, route, sameId } from "../lib.js";
import { DAY, blockedKeys, dayKey, quote, utcDay } from "../pricing.js";

const router = Router();

router.post("/bookings", requireAuth, route(async (req, res) => {
    const { place: placeId } = req.body;
    const name = String(req.body.name || "").trim().slice(0, 100);
    const phone = String(req.body.phone || "").trim().slice(0, 30);
    const guests = parseInt(req.body.numberOfGuests, 10);
    const checkIn = utcDay(req.body.checkIn);
    const checkOut = utcDay(req.body.checkOut);

    assertId(placeId, "Place");
    const place = await Place.findById(placeId);
    if (!place) throw new HttpError(404, "Place not found.");
    if (sameId(place.owner, req.userId)) throw new HttpError(400, "You can't book your own place.");
    if (!checkIn || !checkOut) throw new HttpError(400, "Please choose check-in and check-out dates.");

    if (checkIn < utcDay(new Date())) throw new HttpError(400, "Check-in can't be in the past.");
    const nights = Math.round((checkOut - checkIn) / DAY);
    if (nights < 1) throw new HttpError(400, "Check-out must be after check-in.");
    if (nights > 60) throw new HttpError(400, "Stays are limited to 60 nights.");
    if (!(guests >= 1)) throw new HttpError(400, "Please enter the number of guests.");
    if (guests > place.maxGuests) throw new HttpError(400, `This place hosts up to ${place.maxGuests} guests.`);
    if (!name || !phone) throw new HttpError(400, "Name and phone are required.");

    const blocked = blockedKeys(place);
    for (let t = +checkIn; t < +checkOut; t += DAY) {
        if (blocked.has(dayKey(t))) throw new HttpError(409, "The host isn't taking bookings on some of those nights.");
    }
    const clash = await Booking.exists({ place: place._id, checkIn: { $lt: checkOut }, checkOut: { $gt: checkIn } });
    if (clash) throw new HttpError(409, "Those dates are already booked. Please pick different dates.");

    const { nightsTotal, cleaningFee, total } = quote(place, checkIn, checkOut);
    const booking = await Booking.create({
        place: place._id,
        user: req.userId,
        checkIn,
        checkOut,
        numberOfGuests: guests,
        name,
        phone,
        nightsTotal,
        cleaningFee,
        price: total
    });
    res.status(201).json(booking);
}));

// Your trips, each flagged with whether you've reviewed it yet.
router.get("/bookings", requireAuth, route(async (req, res) => {
    const bookings = await Booking.find({ user: req.userId })
        .sort({ checkIn: -1 })
        .populate("place", "title address photos owner")
        .lean();
    const reviewed = new Set((await Review.distinct("booking", { author: req.userId })).map(String));
    res.json(bookings.map(b => ({ ...b, reviewed: reviewed.has(String(b._id)) })));
}));

router.get("/bookings/:id", requireAuth, route(async (req, res) => {
    assertId(req.params.id, "Booking");
    const booking = await Booking.findOne({ _id: req.params.id, user: req.userId })
        .populate({ path: "place", select: "title address photos owner checkIn checkOut location", populate: { path: "owner", select: "name" } })
        .lean();
    if (!booking) throw new HttpError(404, "We couldn't find that booking.");
    const review = await Review.findOne({ booking: booking._id }).lean();
    res.json({ ...booking, review });
}));

router.delete("/bookings/:id", requireAuth, route(async (req, res) => {
    assertId(req.params.id, "Booking");
    const booking = await Booking.findOne({ _id: req.params.id, user: req.userId });
    if (!booking) throw new HttpError(404, "Booking not found.");
    if (booking.checkIn < new Date()) throw new HttpError(400, "Past or ongoing stays can't be cancelled.");
    await Message.deleteMany({ booking: booking._id });
    await booking.deleteOne();
    res.status(204).end();
}));

export default router;
