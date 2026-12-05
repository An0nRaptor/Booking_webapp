// Seeds demo listings, fake guests with past stays and reviews: `npm run seed`.
// The host account gets a random password unless SEED_HOST_PASSWORD is set,
// so nobody can sign in as the host and edit the demo listings.
// Safe to re-run: it replaces the demo host's listings (and everything
// attached to them) and removes all private demo accounts, whose listings
// share the seed photos.
// Photos are public-domain / CC0 images from Wikimedia Commons, copied into
// GridFS (full size + a card-size thumbnail) so the app never hotlinks.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB, photoBucket } from "./db.js";
import User from "./models/User.js";
import Place from "./models/Place.js";
import Booking from "./models/Booking.js";
import Review from "./models/Review.js";
import Message from "./models/Message.js";
import Wishlist from "./models/Wishlist.js";
import { refreshRating } from "./ratings.js";
import { DAY, utcDay } from "./pricing.js";
import { bookingDoc, cleanupDemos, ensureGuests, reviewDoc } from "./demo.js";

const HOST = { name: "TravelNest Stays", email: "host@travelnest.dev", password: process.env.SEED_HOST_PASSWORD || randomBytes(18).toString("base64url") };
const UA = { "User-Agent": "TravelNestSeed/1.1 (portfolio demo app)" };
// Wikimedia only serves its standard thumbnail widths (e.g. 500, 960, 1280).
const FULL_WIDTH = 1280;
const THUMB_WIDTH = 500;

const usvi = n => `File:USVI IMG ${n}`;
const cabin = n => `File:Interior view - Swedish Log Cabin - Zilker Botanical Garden - Austin, Texas - DSC0${n}.jpg`;

// `at` is [lat, lng]; photos are Commons file titles.
const LISTINGS = [
    {
        title: "Ocean-view villa with a private pool",
        address: "Vagator, North Goa",
        category: "beach",
        at: [15.6018, 73.7339],
        price: 18500,
        weekendPrice: 22000,
        cleaningFee: 1500,
        maxGuests: 8,
        perks: ["wifi", "pool", "parking", "kitchen", "ac", "tv"],
        checkIn: 14,
        checkOut: 11,
        description:
            "A whitewashed villa on the cliffs above the Arabian Sea. Spend the day by the long infinity pool, cook in the bright open kitchen and watch the sunset from the stone patio.\n\nFour bedrooms, a shaded outdoor dining area and a short walk down to the beach.",
        extraInfo: "No parties or events. Pool hours 7 AM – 9 PM.",
        photos: [
            usvi("5409 - Serene tropical poolside with palm trees stone patio and a villa under a bright sky.jpg"),
            usvi("5417 - Serene coastal villa with a long pool surrounded by palm trees and overlooking the ocean under a cloudy sky.jpg"),
            usvi("5201 - Bright modern bedroom with a white vaulted ceiling a colorful zigzag rug and a four-poster bed.jpg"),
            usvi("5159 - Bright modern kitchen with white cabinets a central island and pendant lights under a vaulted ceiling.jpg"),
            usvi("5413 - Sleek white diving board extends over a tranquil pool framed by palm trees and overlooking the ocean under a soft sky.jpg")
        ]
    },
    {
        title: "Private houseboat on the backwaters",
        address: "Alleppey, Kerala",
        category: "waterfront",
        at: [9.4981, 76.3388],
        price: 9500,
        cleaningFee: 0,
        maxGuests: 4,
        perks: ["ac", "kitchen", "tv"],
        checkIn: 12,
        checkOut: 9,
        description:
            "Drift through palm-fringed canals on a traditional kettuvallam. Your own crew cooks fresh Kerala meals on board, and the deck is the best seat in the house for the evening light.",
        extraInfo: "The boat docks overnight from 5:30 PM, as required by local rules.",
        photos: [
            "File:A Houseboat In Kerala Backwaters.jpg",
            "File:Kerala Houseboat View.JPG",
            "File:A Houseboat in Backwaters of Kerala.jpg",
            "File:Kerala Houseboat Breakfast.JPG"
        ]
    },
    {
        title: "Stone cottage with a garden in the hills",
        address: "Coonoor, Nilgiris",
        category: "mountains",
        at: [11.353, 76.7959],
        price: 6200,
        cleaningFee: 600,
        maxGuests: 4,
        perks: ["wifi", "parking", "pets", "kitchen", "workspace"],
        checkIn: 15,
        checkOut: 11,
        description:
            "A quiet stone cottage surrounded by lawns and old trees, made for slow mornings and long walks through the tea estates. Fast Wi-Fi and a desk if you need to work.",
        extraInfo: "Pets welcome. Please keep the garden gate closed.",
        photos: ["File:Fox Hill Cottage 2019-04-23 (1).jpg", "File:Fox Hill Cottage 2019-04-23 (2).jpg", "File:Fox Hill Cottage 2019-04-23 (3).jpg"]
    },
    {
        title: "Bright apartment close to the sea face",
        address: "Bandra West, Mumbai",
        category: "city",
        at: [19.0596, 72.8295],
        price: 7800,
        weekendPrice: 8900,
        cleaningFee: 800,
        maxGuests: 3,
        perks: ["wifi", "ac", "kitchen", "tv", "workspace"],
        checkIn: 13,
        checkOut: 11,
        description:
            "A light-filled apartment with a big living room, a fully equipped kitchen and a calm bedroom. Cafés, the promenade and the station are all within a few minutes’ walk.",
        extraInfo: "No smoking indoors. Quiet hours after 10 PM.",
        photos: [
            "File:Living room in apartment of Condomínio do Edifício Zaher, Le Blond, Rio de Janeiro, Brazil.jpg",
            usvi("5175 - White-walled bedroom with a four-poster bed colorful rug and modern furniture in bright airy setting.jpg"),
            "File:Apartment Kitchen in Washington, DC.jpg"
        ]
    },
    {
        title: "Beach hut steps from the sand",
        address: "Palolem, South Goa",
        category: "beach",
        at: [15.01, 74.0232],
        price: 4200,
        weekendPrice: 4900,
        cleaningFee: 300,
        maxGuests: 2,
        perks: ["wifi", "pets"],
        checkIn: 12,
        checkOut: 10,
        description: "Wake up to the sound of waves in a simple, breezy hut on one of Goa’s calmest beaches. Ideal for two.",
        extraInfo: "Shared bathroom block. Beach towels provided.",
        photos: [
            "File:Palolem Beach India.jpg",
            usvi("5176 - Modern white table sits under a covered patio with stone walls and arched openings overlooking a pool and palm trees.jpg")
        ]
    },
    {
        title: "Riverside retreat near the Ganga",
        address: "Tapovan, Rishikesh",
        category: "mountains",
        at: [30.125, 78.32],
        price: 3800,
        cleaningFee: 300,
        maxGuests: 2,
        perks: ["wifi", "workspace", "parking"],
        checkIn: 12,
        checkOut: 10,
        description:
            "A calm room a short walk from the river and the yoga shalas of Tapovan. Mornings start with the sound of temple bells; evenings with the aarti at the ghats.",
        extraInfo: "Vegetarian kitchen. No alcohol on the premises.",
        photos: [
            "File:Rishikesh Holy Haven.jpg",
            usvi("5188 - Minimalist bedroom with white furniture a bed desk and lamp in soft light.jpg"),
            usvi("5198 - Minimalist white bathroom with light wood flooring a sleek vanity and a modern toilet featuring clean lines and soft lighting.jpg")
        ]
    },
    {
        title: "Log cabin above Old Manali",
        address: "Old Manali, Himachal Pradesh",
        category: "mountains",
        at: [32.2522, 77.1781],
        price: 5400,
        weekendPrice: 6400,
        cleaningFee: 500,
        maxGuests: 4,
        perks: ["wifi", "parking", "kitchen", "pets"],
        checkIn: 14,
        checkOut: 11,
        description:
            "A warm timber cabin among the deodars, ten minutes’ walk above the cafés of Old Manali. Thick blankets, a wood-panelled living room and views of the Dhauladhar on clear mornings.",
        extraInfo: "The last 200 m is a footpath; we help with luggage. Heaters on request in winter.",
        photos: [cabin("8808"), cabin("8809"), cabin("8815")]
    },
    {
        title: "Cliffside suite with a sea-view terrace",
        address: "North Cliff, Varkala",
        category: "beach",
        at: [8.7351, 76.7036],
        price: 7200,
        weekendPrice: 8400,
        cleaningFee: 700,
        maxGuests: 2,
        perks: ["wifi", "ac", "tv", "workspace"],
        checkIn: 14,
        checkOut: 11,
        description:
            "A bright suite on Varkala’s red cliffs with a private stone terrace over the sea. Watch the fishing boats come in from bed, then take the steps down to the beach.",
        extraInfo: "Not suitable for small children (open terrace edge).",
        photos: [
            usvi("5164 - Spacious stone terrace with white railings overlooks the ocean and lush palm trees under a cloudy sky.jpg"),
            usvi("5267S page1 - Spacious bedroom with a white bed wooden floor blue ceiling and desk area under warm light.jpg"),
            usvi("5253 - White-tiled bathroom with large glass doors opens to a serene ocean view and lush greenery.jpg"),
            usvi("5258 - Luxurious bathroom with a large bathtub two woven wicker chairs and a view of the ocean through glass doors.jpg"),
            usvi("5165 - Serene outdoor terrace with white railings overlooks lush palm trees and a calm blue sea.jpg")
        ]
    },
    {
        title: "Garden resort room with a shared pool",
        address: "Auroville, Puducherry",
        category: "countryside",
        at: [12.0069, 79.8106],
        price: 5600,
        cleaningFee: 400,
        maxGuests: 3,
        perks: ["wifi", "pool", "ac", "parking"],
        checkIn: 13,
        checkOut: 11,
        description:
            "A peaceful room in a small garden resort on the edge of Auroville, with a long pool shaded by palms. Cycle to the Matrimandir in the morning and to the French Quarter cafés in the evening.",
        extraInfo: "Bicycles free for guests. Pool closes at 8 PM.",
        photos: [
            usvi("5359 - Serene poolside resort with turquoise-roofed cabanas and palm trees under a cloudy sky.jpg"),
            usvi("5366 - Spacious stone patio surrounds a long swimming pool with palm trees and a building featuring bright blue roofs under an overcast sky.jpg"),
            usvi("5200 - Bright minimalist bedroom with a white canopy bed wicker chair and a colorful zigzag rug under soft natural light.jpg"),
            usvi("5254 - Modern bathroom with a blue ceiling wooden vanity and two woven chairs on a white rug.jpg"),
            usvi("5365 - Serene outdoor pool area with stone tiles palm trees and buildings featuring vibrant blue roofs under a cloudy sky.jpg")
        ]
    },
    {
        title: "Coffee-estate homestay with a garden pavilion",
        address: "Madikeri, Coorg",
        category: "countryside",
        at: [12.4244, 75.7382],
        price: 4800,
        weekendPrice: 5600,
        cleaningFee: 400,
        maxGuests: 5,
        perks: ["wifi", "parking", "kitchen", "pets"],
        checkIn: 13,
        checkOut: 11,
        description:
            "Stay on a working coffee estate with a thatched garden pavilion, winding stone paths and a cosy stone-walled living room full of books. Estate walks and home-cooked Kodava meals on request.",
        extraInfo: "Leeches are common in the monsoon; we provide socks and salt.",
        photos: [
            usvi("5403 - Thatched-roof pavilion with stone sculptures and tropical plants inviting relaxation in a serene garden setting.jpg"),
            usvi("5374 - Stone-paved path winds through lush tropical foliage leading to a serene coastal view with palm trees and rocky cliffs in the distance.jpg"),
            usvi("5227 - Cozy eclectic living room with exposed beams stone walls and vintage furniture featuring a large bookshelf art displays and warm lighting.jpg"),
            usvi("5190 - Minimalist bedroom with white walls a wooden bed frame and a colorful zigzag rug under soft natural light.jpg")
        ]
    },
    {
        title: "Modern flat near the Indiranagar cafés",
        address: "Indiranagar, Bengaluru",
        category: "city",
        at: [12.9719, 77.6412],
        price: 4500,
        cleaningFee: 500,
        maxGuests: 3,
        perks: ["wifi", "ac", "kitchen", "tv", "workspace", "parking"],
        checkIn: 14,
        checkOut: 11,
        description:
            "A clean, modern flat on a leafy street, a few minutes from 100 Feet Road’s cafés and the metro. Good desk, fast fibre and a full kitchen for longer work stays.",
        extraInfo: "Lift building. Visitors need to sign in with security.",
        photos: [
            usvi("5236 - White lounge chairs arranged in a living room with a TV and patterned rug.jpg"),
            usvi("5428 - Modern white kitchen with sleek cabinets marble flooring and stainless steel appliances.jpg"),
            usvi("5203 - Bright minimalist bedroom with white walls and a high ceiling featuring a colorful zigzag rug a wooden desk and a bed with a canopy.jpg"),
            usvi("5425 - Modern bathroom with sleek gray walls white cabinets and a large mirror above the sink A walk-in shower is visible to the right.jpg")
        ]
    },
    {
        title: "Sea-view studio above Kudle Beach",
        address: "Kudle Beach, Gokarna",
        category: "beach",
        at: [14.5398, 74.3164],
        price: 3600,
        weekendPrice: 4300,
        cleaningFee: 300,
        maxGuests: 2,
        perks: ["wifi", "pets"],
        checkIn: 12,
        checkOut: 10,
        description: "A simple, airy studio with a stone balcony over the bay. Walk the cliff trail to Om Beach or do nothing at all.",
        extraInfo: "Water is solar-heated; hot water is best in the afternoon.",
        photos: [
            usvi("5368 - Stone patio with white railings overlooks lush palm trees and the ocean under an overcast sky.jpg"),
            usvi("5173 - Minimalist bedroom with white bedding a wooden chair and a standing fan near a door.jpg"),
            usvi("5197 - Modern bathroom with glass shower doors white tiles and a sleek design viewed from inside the shower area.jpg")
        ]
    },
    {
        title: "Heritage townhouse in Fort Kochi",
        address: "Fort Kochi, Kerala",
        category: "waterfront",
        at: [9.9658, 76.2421],
        price: 8600,
        weekendPrice: 9800,
        cleaningFee: 900,
        maxGuests: 6,
        perks: ["wifi", "ac", "kitchen", "tv", "parking"],
        checkIn: 14,
        checkOut: 11,
        description:
            "A restored colonial townhouse with arched windows, a stone courtyard and three airy bedrooms. Walk to the Chinese fishing nets, the art cafés and the harbour at sunset.",
        extraInfo: "Heritage building: please no shoes on the upstairs wooden floors.",
        photos: [
            usvi("5350 - White arched portico with stone steps and glass doors set on a tiled courtyard under a bright sky.jpg"),
            usvi("5357 - Stately white villa with a turquoise roof and arched glass windows set on a stone patio under a cloudy sky surrounded by palm trees.jpg"),
            usvi("5354 - Stone patio extends from a white building with arched windows leading to lush green lawns and palm trees overlooking the ocean.jpg"),
            usvi("5174 - White bedroom with vaulted ceiling bed dresser and window letting in soft light.jpg"),
            usvi("5427 - Modern white kitchen with stainless steel sink appliances and marble floor.jpg"),
            usvi("5426 - Elegant marble bathroom with a sleek vanity and walk-in shower featuring polished stone walls and floors.jpg")
        ]
    }
];

async function commonsUrls(titles) {
    const u = new URL("https://commons.wikimedia.org/w/api.php");
    const params = { action: "query", format: "json", prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: String(FULL_WIDTH), titles: titles.join("|") };
    Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
    const json = await (await fetch(u, { headers: UA })).json();
    const byTitle = {};
    for (const p of Object.values(json.query.pages)) {
        const info = p.imageinfo?.[0];
        const license = info?.extmetadata?.LicenseShortName?.value || "";
        if (!info || !/^(CC0|Public domain|PD)/i.test(license)) throw new Error(`Not usable (${license || "missing"}): ${p.title}`);
        byTitle[p.title] = info.thumburl;
    }
    // The API normalises titles; map ours via the normalized list.
    for (const n of json.query.normalized || []) byTitle[n.from] = byTitle[n.to];
    return titles.map(t => byTitle[t] || byTitle[t.replace(/_/g, " ")]);
}

async function download(url) {
    for (let attempt = 0; attempt < 4; attempt++) {
        const res = await fetch(url, { headers: UA });
        if (res.ok) return { buffer: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") || "image/jpeg" };
        if (res.status !== 429) throw new Error(`Download failed (${res.status}): ${url}`);
        await new Promise(r => setTimeout(r, 5000 * (attempt + 1)));
    }
    throw new Error(`Rate limited: ${url}`);
}

function put(buffer, contentType, metadata) {
    return new Promise((resolve, reject) => {
        const stream = photoBucket().openUploadStream("seed.jpg", { metadata: { contentType, seed: true, ...metadata } });
        stream.on("error", reject).on("finish", () => resolve(stream.id));
        stream.end(buffer);
    });
}

// Full image plus a card-size thumbnail (Commons resizes for us).
async function storePhoto(url) {
    const full = await download(url);
    let thumb;
    const thumbUrl = url.replace(/\/\d+px-/, `/${THUMB_WIDTH}px-`);
    if (thumbUrl !== url) {
        const small = await download(thumbUrl).catch(() => null);
        if (small) thumb = await put(small.buffer, small.type, {});
    }
    const id = await put(full.buffer, full.type, thumb ? { thumb } : {});
    return `/api/photos/${id}`;
}

async function upsertUser({ name, email, password }) {
    const hash = await bcrypt.hash(password, 10);
    return User.findOneAndUpdate({ email }, { name, email, password: hash }, { upsert: true, new: true, setDefaultsOnInsert: true });
}

await connectDB();
await Promise.all([Place, Booking, Review, Message, Wishlist, User].map(m => m.syncIndexes()));
const host = await upsertUser(HOST);
const guests = await ensureGuests();

// Private demo accounts reuse the seed photos, so they go first.
let demos = 0;
for (let n; (n = await cleanupDemos({ limit: 200, maxAge: 0 })); ) demos += n;

// Clear the previous demo listings and everything attached to them.
const oldIds = await Place.distinct("_id", { owner: host._id });
const oldBookings = await Booking.distinct("_id", { place: { $in: oldIds } });
await Promise.all([
    Review.deleteMany({ place: { $in: oldIds } }),
    Message.deleteMany({ booking: { $in: oldBookings } }),
    Wishlist.updateMany({ places: { $in: oldIds } }, { $pull: { places: { $in: oldIds } } })
]);
await Booking.deleteMany({ _id: { $in: oldBookings } });
await Place.deleteMany({ owner: host._id });
const seedFiles = await photoBucket().find({ "metadata.seed": true }).toArray();
for (const f of seedFiles) await photoBucket().delete(f._id);

// Remove throwaway accounts created by API smoke tests.
const testUsers = await User.find({ email: /@test\.dev$/ });
if (testUsers.length) {
    const ids = testUsers.map(u => u._id);
    const testPlaces = await Place.distinct("_id", { owner: { $in: ids } });
    const testBookings = await Booking.distinct("_id", { $or: [{ user: { $in: ids } }, { place: { $in: testPlaces } }] });
    await Promise.all([
        Review.deleteMany({ $or: [{ author: { $in: ids } }, { place: { $in: testPlaces } }] }),
        Message.deleteMany({ booking: { $in: testBookings } }),
        Wishlist.deleteMany({ user: { $in: ids } })
    ]);
    await Booking.deleteMany({ _id: { $in: testBookings } });
    await Place.deleteMany({ _id: { $in: testPlaces } });
    await User.deleteMany({ _id: { $in: ids } });
}

// Oldest first, so "Newest" shows the villa on top.
const created = [];
for (const [i, { at, ...listing }] of [...LISTINGS].reverse().entries()) {
    const urls = await commonsUrls(listing.photos);
    const photos = [];
    for (const url of urls) photos.push(await storePhoto(url));
    const place = await Place.create({
        ...listing,
        photos,
        location: { type: "Point", coordinates: [at[1], at[0]] },
        owner: host._id,
        createdAt: new Date(Date.now() - (LISTINGS.length - i) * 7 * DAY)
    });
    created.push(place);
    console.log(`✓ ${listing.title} (${photos.length} photos)`);
}

// Stay history: past stays (most reviewed) and a couple of upcoming ones,
// so cards show ratings and the booking calendar shows taken nights.
const today = utcDay(new Date());
const bookings = [];
created.forEach((place, k) => {
    const pastStays = 3 + (k % 4);
    for (let s = 0; s < pastStays; s++) {
        const start = new Date(+today - (20 + s * 23 + k * 3) * DAY);
        bookings.push(bookingDoc(place, guests[(k + s) % guests.length], start, 2 + ((k + s) % 3), 2));
    }
    for (let s = 0; s < 2; s++) {
        const start = new Date(+today + (9 + s * 26 + k * 2) * DAY);
        bookings.push(bookingDoc(place, guests[(k + s + 3) % guests.length], start, 2 + (s % 2), 2));
    }
});
const saved = await Booking.insertMany(bookings);
const reviews = saved
    .filter(b => b.checkOut <= new Date())
    .filter((_, i) => i % 5 !== 4)
    .map((b, i) => reviewDoc({ place: b.place, booking: b._id, author: b.user, i, reply: i % 3 === 0, createdAt: new Date(+b.checkOut + DAY) }));
await Review.insertMany(reviews);
await Promise.all(created.map(p => refreshRating(p._id)));

console.log(
    `Seeded ${LISTINGS.length} listings, ${saved.length} bookings and ${reviews.length} reviews. ` +
        `Removed ${demos} demo and ${testUsers.length} test accounts.`
);
await mongoose.disconnect();
