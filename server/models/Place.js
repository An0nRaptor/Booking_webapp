import mongoose from "mongoose";

export const PERKS = ["wifi", "parking", "tv", "pets", "kitchen", "pool", "ac", "workspace"];
export const CATEGORIES = ["beach", "mountains", "city", "countryside", "waterfront"];

// Per-day host settings: a price override and/or a blocked night.
// Dates are stored as UTC midnight of the night's calendar day.
const daySchema = new mongoose.Schema(
    {
        date: { type: Date, required: true },
        price: { type: Number, min: 1 },
        blocked: { type: Boolean, default: false }
    },
    { _id: false }
);

const placeSchema = new mongoose.Schema(
    {
        owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        title: { type: String, required: true, trim: true },
        address: { type: String, required: true, trim: true },
        category: { type: String, enum: CATEGORIES, default: "city" },
        // GeoJSON point ([lng, lat]) for the map search.
        location: {
            type: { type: String, enum: ["Point"] },
            coordinates: { type: [Number], default: undefined }
        },
        photos: [String],
        description: String,
        perks: [{ type: String, enum: PERKS }],
        extraInfo: String,
        checkIn: { type: Number, min: 0, max: 23, default: 14 },
        checkOut: { type: Number, min: 0, max: 23, default: 11 },
        maxGuests: { type: Number, min: 1, default: 2 },
        price: { type: Number, min: 1, required: true },
        // Friday and Saturday nights, when set.
        weekendPrice: { type: Number, min: 1 },
        cleaningFee: { type: Number, min: 0, default: 0 },
        calendar: [daySchema],
        // Denormalised from Review so lists can sort and show stars cheaply.
        rating: {
            avg: { type: Number, default: 0 },
            count: { type: Number, default: 0 },
            // Bayesian average used by the "Recommended" sort.
            score: { type: Number, default: 4.2 },
            cleanliness: Number,
            accuracy: Number,
            communication: Number,
            location: Number,
            value: Number
        },
        // Private demo copies: reachable by link, never listed in search.
        unlisted: { type: Boolean, default: false }
    },
    { timestamps: true }
);

placeSchema.index({ location: "2dsphere" });
placeSchema.index({ unlisted: 1, createdAt: -1 });
placeSchema.index({ unlisted: 1, price: 1 });
placeSchema.index({ unlisted: 1, "rating.score": -1 });
placeSchema.index({ owner: 1 });

export default mongoose.models.Place || mongoose.model("Place", placeSchema);
