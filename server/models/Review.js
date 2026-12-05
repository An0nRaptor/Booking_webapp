import mongoose from "mongoose";

export const ASPECTS = ["cleanliness", "accuracy", "communication", "location", "value"];

const score = { type: Number, required: true, min: 1, max: 5 };

const reviewSchema = new mongoose.Schema(
    {
        place: { type: mongoose.Schema.Types.ObjectId, ref: "Place", required: true },
        // One review per completed stay.
        booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true, unique: true },
        author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        ratings: Object.fromEntries(ASPECTS.map(a => [a, score])),
        overall: { type: Number, required: true },
        comment: { type: String, required: true, trim: true, maxlength: 2000 },
        hostReply: {
            text: { type: String, trim: true, maxlength: 1000 },
            at: Date
        }
    },
    { timestamps: true }
);

reviewSchema.index({ place: 1, createdAt: -1 });
reviewSchema.index({ author: 1 });

export default mongoose.models.Review || mongoose.model("Review", reviewSchema);
