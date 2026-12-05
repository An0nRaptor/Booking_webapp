import { Router } from "express";
import mongoose from "mongoose";
import Place from "../models/Place.js";
import Booking from "../models/Booking.js";
import Message from "../models/Message.js";
import { HttpError, assertId, requireAuth, route, sameId } from "../lib.js";

const router = Router();

// A booking's guest and host are the only two people in its thread.
async function threadFor(bookingId, userId) {
    assertId(bookingId, "Conversation");
    const booking = await Booking.findById(bookingId)
        .populate({ path: "place", select: "title address photos owner", populate: { path: "owner", select: "name" } })
        .populate("user", "name")
        .lean();
    if (!booking || !booking.place) throw new HttpError(404, "Conversation not found.");
    const isGuest = sameId(booking.user, userId);
    const isHost = sameId(booking.place.owner, userId);
    if (!isGuest && !isHost) throw new HttpError(404, "Conversation not found.");
    const other = isGuest ? booking.place.owner : booking.user;
    return { booking, role: isGuest ? "guest" : "host", other };
}

router.get("/inbox", requireAuth, route(async (req, res) => {
    const me = new mongoose.Types.ObjectId(req.userId);
    const myPlaces = await Place.distinct("_id", { owner: me });
    const bookingIds = await Booking.distinct("_id", { $or: [{ user: me }, { place: { $in: myPlaces } }] });

    const threads = await Message.aggregate([
        { $match: { booking: { $in: bookingIds } } },
        { $sort: { createdAt: -1 } },
        {
            $group: {
                _id: "$booking",
                last: { $first: "$$ROOT" },
                unread: { $sum: { $cond: [{ $and: [{ $eq: ["$recipient", me] }, { $not: ["$readAt"] }] }, 1, 0] } }
            }
        },
        { $sort: { "last.createdAt": -1 } },
        { $limit: 100 }
    ]);
    const bookings = await Booking.find({ _id: { $in: threads.map(t => t._id) } }, "place user checkIn checkOut")
        .populate({ path: "place", select: "title photos owner", populate: { path: "owner", select: "name" } })
        .populate("user", "name")
        .lean();
    const byId = new Map(bookings.map(b => [String(b._id), b]));

    res.json(
        threads
            .map(t => {
                const b = byId.get(String(t._id));
                if (!b?.place) return null;
                const role = sameId(b.user, me) ? "guest" : "host";
                return {
                    booking: b._id,
                    role,
                    with: role === "guest" ? b.place.owner?.name : b.user?.name,
                    place: { _id: b.place._id, title: b.place.title, photo: b.place.photos?.[0] },
                    checkIn: b.checkIn,
                    checkOut: b.checkOut,
                    last: { text: t.last.text, at: t.last.createdAt, mine: sameId(t.last.sender, me) },
                    unread: t.unread
                };
            })
            .filter(Boolean)
    );
}));

router.get("/inbox/unread", requireAuth, route(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ count: await Message.countDocuments({ recipient: req.userId, readAt: null }) });
}));

// Opening a thread marks the other person's messages as read.
router.get("/bookings/:id/messages", requireAuth, route(async (req, res) => {
    const { booking, role, other } = await threadFor(req.params.id, req.userId);
    const messages = await Message.find({ booking: booking._id }, "sender text createdAt readAt").sort({ createdAt: 1 }).limit(500).lean();
    await Message.updateMany({ booking: booking._id, recipient: req.userId, readAt: null }, { $set: { readAt: new Date() } });
    res.set("Cache-Control", "no-store");
    res.json({
        role,
        with: { _id: other?._id, name: other?.name },
        booking: {
            _id: booking._id,
            checkIn: booking.checkIn,
            checkOut: booking.checkOut,
            numberOfGuests: booking.numberOfGuests,
            price: booking.price,
            place: { _id: booking.place._id, title: booking.place.title, address: booking.place.address, photo: booking.place.photos?.[0] }
        },
        messages: messages.map(m => ({ _id: m._id, text: m.text, at: m.createdAt, mine: sameId(m.sender, req.userId), read: Boolean(m.readAt) }))
    });
}));

router.post("/bookings/:id/messages", requireAuth, route(async (req, res) => {
    const { booking, other } = await threadFor(req.params.id, req.userId);
    const text = String(req.body.text || "").trim();
    if (!text) throw new HttpError(400, "Please write a message.");
    if (!other?._id) throw new HttpError(400, "This conversation is closed.");
    const msg = await Message.create({ booking: booking._id, sender: req.userId, recipient: other._id, text: text.slice(0, 2000) });
    res.status(201).json({ _id: msg._id, text: msg.text, at: msg.createdAt, mine: true, read: false });
}));

export default router;
