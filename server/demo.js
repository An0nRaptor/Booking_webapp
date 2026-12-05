// "Try the demo": every visitor gets a private account that is both a guest
// (a past stay to review, an upcoming trip, a wishlist) and a host (two
// unlisted copies of seeded listings with bookings, reviews and messages).
// Demo accounts and everything they touched are removed after 24 hours.
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { photoBucket } from "./db.js";
import User from "./models/User.js";
import Place from "./models/Place.js";
import Booking from "./models/Booking.js";
import Review, { ASPECTS } from "./models/Review.js";
import Message from "./models/Message.js";
import Wishlist from "./models/Wishlist.js";
import { refreshRating } from "./ratings.js";
import { DAY, quote, utcDay } from "./pricing.js";

export const DEMO_TTL = 24 * 60 * 60 * 1000;

// Fake guests who book, review and message. Seeded with random passwords.
export const GUESTS = [
    { name: "Ananya Iyer", email: "ananya@guests.travelnest.dev" },
    { name: "Kabir Mehta", email: "kabir@guests.travelnest.dev" },
    { name: "Priya Nair", email: "priya@guests.travelnest.dev" },
    { name: "Arjun Rao", email: "arjun@guests.travelnest.dev" },
    { name: "Meera Kapoor", email: "meera@guests.travelnest.dev" },
    { name: "Rohan Das", email: "rohan@guests.travelnest.dev" }
];

export const REVIEW_TEXTS = [
    "Exactly like the photos. Spotless, quiet and the host replied within minutes every time.",
    "We had a wonderful long weekend here. The beds were comfortable and the location was perfect for exploring.",
    "Lovely place with a great view. Check-in was easy and everything we needed was there.",
    "Clean, calm and well equipped. We'd happily come back next year.",
    "Great value for the area. A couple of small things needed fixing, but the host sorted them quickly.",
    "The photos don't do it justice. Mornings on the terrace were the highlight of our trip.",
    "Comfortable stay with fast Wi-Fi. I worked from here for a few days without any trouble.",
    "Our family of four had plenty of space. The kitchen made it easy to cook our own meals.",
    "Peaceful and beautifully kept. Clear instructions and a warm welcome.",
    "Good stay overall. A little noisy in the evening, but the place itself was lovely.",
    "Thoughtful touches everywhere, from the fresh flowers to the local snack basket.",
    "Easy to find, easy to settle in. Would recommend to friends."
];

export const HOST_REPLIES = [
    "Thank you for staying with us! You're welcome back any time.",
    "So glad you enjoyed it. Thanks for looking after the place so well.",
    "Thanks for the kind words, and for the tip. We've fixed it since your stay."
];

// Seeded listings copied into each demo account as its own places.
export const DEMO_TEMPLATE_TITLES = ["Stone cottage with a garden in the hills", "Bright apartment close to the sea face"];
const DEMO_TRIP_TITLES = { past: "Beach hut steps from the sand", upcoming: "Private houseboat on the backwaters" };
const DEMO_WISHLIST_TITLES = ["Ocean-view villa with a private pool", "Log cabin above Old Manali", "Riverside retreat near the Ganga"];

// Deterministic "random" so every demo looks alike but not robotic.
const pick = (list, i) => list[i % list.length];
const day = n => new Date(+utcDay(new Date()) + n * DAY);
const round100 = n => Math.round(n / 100) * 100;

function ratingsFor(i) {
    // Mostly 5s with the occasional 4 (and one 3 now and then).
    return Object.fromEntries(ASPECTS.map((a, k) => [a, (i * 7 + k * 3) % 11 === 0 ? 3 : (i + k) % 4 === 0 ? 4 : 5]));
}

export function reviewDoc({ place, booking, author, i, reply, createdAt }) {
    const ratings = ratingsFor(i);
    const overall = Math.round((ASPECTS.reduce((s, a) => s + ratings[a], 0) / ASPECTS.length) * 10) / 10;
    return {
        place,
        booking,
        author,
        ratings,
        overall,
        comment: pick(REVIEW_TEXTS, i),
        hostReply: reply ? { text: pick(HOST_REPLIES, i), at: new Date(+createdAt + DAY) } : undefined,
        createdAt,
        updatedAt: createdAt
    };
}

export function bookingDoc(place, guest, checkIn, nights, guests = 2) {
    const checkOut = new Date(+checkIn + nights * DAY);
    const q = quote(place, checkIn, checkOut);
    return {
        place: place._id,
        user: guest._id,
        name: guest.name,
        phone: "+91 98" + String(10000000 + ((+checkIn / DAY) % 89999999)).slice(0, 8),
        checkIn,
        checkOut,
        numberOfGuests: Math.min(guests, place.maxGuests),
        nightsTotal: q.nightsTotal,
        cleaningFee: q.cleaningFee,
        price: q.total,
        createdAt: new Date(Math.min(Date.now(), +checkIn - 20 * DAY))
    };
}

export async function ensureGuests() {
    const existing = await User.find({ email: { $in: GUESTS.map(g => g.email) } }).lean();
    const missing = GUESTS.filter(g => !existing.some(u => u.email === g.email));
    if (missing.length) {
        const hash = await bcrypt.hash(randomBytes(18).toString("base64url"), 8);
        existing.push(...(await User.insertMany(missing.map(g => ({ ...g, password: hash })))));
    }
    return GUESTS.map(g => existing.find(u => u.email === g.email));
}

// A free window for a stay of `nights`, starting somewhere in [from, to].
async function freeWindow(place, fromDay, toDay, nights) {
    const busy = await Booking.find({ place: place._id, checkOut: { $gt: day(fromDay) } }, "checkIn checkOut").lean();
    const blocked = new Set((place.calendar || []).filter(c => c.blocked).map(c => +c.date));
    for (let start = fromDay; start <= toDay; start++) {
        const ci = day(start);
        const co = day(start + nights);
        const clash = busy.some(b => b.checkIn < co && b.checkOut > ci);
        const shut = Array.from({ length: nights }, (_, k) => +day(start + k)).some(t => blocked.has(t));
        if (!clash && !shut) return ci;
    }
    return null;
}

const STAY_PLAN = [
    // [days from today, nights, guests]
    [-160, 3, 2], [-128, 2, 2], [-101, 4, 3], [-77, 2, 1], [-55, 3, 2], [-34, 2, 2], [-15, 3, 4],
    [-2, 4, 2], [5, 3, 2], [16, 2, 2], [29, 5, 3], [47, 2, 2]
];

export async function createDemo() {
    const [guests, templates, trips, saved] = await Promise.all([
        ensureGuests(),
        Place.find({ title: { $in: DEMO_TEMPLATE_TITLES }, unlisted: { $ne: true } }).lean(),
        Place.find({ title: { $in: Object.values(DEMO_TRIP_TITLES) }, unlisted: { $ne: true } }).lean(),
        Place.find({ title: { $in: DEMO_WISHLIST_TITLES }, unlisted: { $ne: true } }, "_id").lean()
    ]);

    const user = await User.create({
        name: "Demo Traveller",
        email: `demo-${randomBytes(6).toString("hex")}@demo.travelnest.dev`,
        password: await bcrypt.hash(randomBytes(18).toString("base64url"), 8),
        isDemo: true
    });

    // ---- As a host: two private listings with history ----
    const clones = await Place.insertMany(
        templates.map((t, k) => {
            const price = t.price;
            return {
                owner: user._id,
                title: t.title,
                address: t.address,
                category: t.category,
                location: t.location,
                photos: t.photos,
                description: t.description,
                perks: t.perks,
                extraInfo: t.extraInfo,
                checkIn: t.checkIn,
                checkOut: t.checkOut,
                maxGuests: t.maxGuests,
                price,
                weekendPrice: round100(price * 1.2),
                cleaningFee: t.cleaningFee || 500,
                // A few nights blocked and a festive price, to show the calendar.
                calendar: [
                    ...[38, 39, 40].map(n => ({ date: day(n + k * 3), blocked: true })),
                    { date: day(22 + k), price: round100(price * 1.5) },
                    { date: day(23 + k), price: round100(price * 1.5) }
                ],
                unlisted: true
            };
        })
    );

    const bookings = [];
    clones.forEach((place, k) => {
        STAY_PLAN.forEach(([offset, nights, count], i) => {
            if (k === 1 && i % 3 === 1) return; // the second listing is a bit quieter
            bookings.push(bookingDoc(place, pick(guests, i + k * 2), day(offset + k * 2), nights, count));
        });
    });
    const hostBookings = await Booking.insertMany(bookings);

    const now = new Date();
    const past = hostBookings.filter(b => b.checkOut <= now);
    const reviews = past
        .filter((_, i) => i % 4 !== 3)
        .map((b, i, list) =>
            reviewDoc({
                place: b.place,
                booking: b._id,
                author: b.user,
                i: i + 3,
                // Leave the newest review unanswered so there's one to reply to.
                reply: i < list.length - 1 && i % 2 === 0,
                createdAt: new Date(+b.checkOut + DAY)
            })
        );
    await Review.insertMany(reviews);

    // ---- As a guest: a stay to review and an upcoming trip ----
    const pastTrip = trips.find(t => t.title === DEMO_TRIP_TITLES.past);
    const nextTrip = trips.find(t => t.title === DEMO_TRIP_TITLES.upcoming);
    const guestBookings = [];
    if (pastTrip) guestBookings.push(bookingDoc(pastTrip, user, day(-12), 3, 2));
    const nextStart = nextTrip && (await freeWindow(nextTrip, 21, 90, 2));
    if (nextStart) guestBookings.push(bookingDoc(nextTrip, user, nextStart, 2, 2));
    const myTrips = await Booking.insertMany(guestBookings);

    // ---- Messages: one unread in each inbox role ----
    const upcomingHosted = hostBookings.find(b => b.checkIn > now);
    const pastHosted = past[past.length - 1];
    const t = ms => new Date(Date.now() - ms);
    const messages = [];
    if (pastHosted) {
        messages.push(
            { booking: pastHosted._id, sender: pastHosted.user, recipient: user._id, text: "Hi! Is there parking near the entrance? We're driving down.", createdAt: t(20 * DAY), readAt: t(20 * DAY) },
            { booking: pastHosted._id, sender: user._id, recipient: pastHosted.user, text: "Yes, there's a free spot right by the gate. See you soon!", createdAt: t(20 * DAY - 3600e3), readAt: t(19 * DAY) },
            { booking: pastHosted._id, sender: pastHosted.user, recipient: user._id, text: "Thanks again for a lovely stay.", createdAt: t(13 * DAY), readAt: t(13 * DAY) }
        );
    }
    if (upcomingHosted) {
        messages.push({
            booking: upcomingHosted._id,
            sender: upcomingHosted.user,
            recipient: user._id,
            text: "Hello! We're arriving around 8 PM on the first day. Is a late check-in okay?",
            createdAt: t(2 * 3600e3)
        });
    }
    const upcomingTrip = myTrips.find(b => b.checkIn > now);
    if (upcomingTrip && nextTrip) {
        messages.push({
            booking: upcomingTrip._id,
            sender: nextTrip.owner,
            recipient: user._id,
            text: "Namaste and welcome aboard! The boat leaves from the Punnamada jetty at 12 PM. Lunch is served on board, so come hungry.",
            createdAt: t(5 * 3600e3)
        });
    }
    await Message.insertMany(messages);

    if (saved.length) await Wishlist.create({ user: user._id, name: "Weekend getaways", places: saved.map(p => p._id) });

    await Promise.all(clones.map(c => refreshRating(c._id)));
    return user;
}

// Removes expired demo accounts and everything that hangs off them.
export async function cleanupDemos({ limit = 25, maxAge = DEMO_TTL } = {}) {
    const users = await User.find({ isDemo: true, createdAt: { $lt: new Date(Date.now() - maxAge) } }, "_id").limit(limit).lean();
    if (!users.length) return 0;
    const ids = users.map(u => u._id);
    const placeIds = await Place.distinct("_id", { owner: { $in: ids } });
    const bookingIds = await Booking.distinct("_id", { $or: [{ user: { $in: ids } }, { place: { $in: placeIds } }] });
    const touched = (await Review.distinct("place", { author: { $in: ids } })).filter(
        p => !placeIds.some(id => String(id) === String(p))
    );

    await Promise.all([
        Review.deleteMany({ $or: [{ author: { $in: ids } }, { place: { $in: placeIds } }] }),
        Message.deleteMany({ booking: { $in: bookingIds } }),
        Wishlist.deleteMany({ user: { $in: ids } }),
        Wishlist.updateMany({ places: { $in: placeIds } }, { $pull: { places: { $in: placeIds } } })
    ]);
    await Booking.deleteMany({ _id: { $in: bookingIds } });
    await Place.deleteMany({ _id: { $in: placeIds } });

    // Photos demo users uploaded themselves (seed photos are never theirs).
    const files = await photoBucket().find({ "metadata.owner": { $in: ids.map(String) } }, { projection: { _id: 1 } }).toArray();
    for (const f of files) await photoBucket().delete(f._id).catch(() => {});

    await User.deleteMany({ _id: { $in: ids } });
    await Promise.all(touched.map(refreshRating));
    return users.length;
}
