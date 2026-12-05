import mongoose from "mongoose";

const wishlistSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        name: { type: String, required: true, trim: true, maxlength: 50 },
        places: [{ type: mongoose.Schema.Types.ObjectId, ref: "Place" }]
    },
    { timestamps: true }
);

wishlistSchema.index({ user: 1, updatedAt: -1 });

export default mongoose.models.Wishlist || mongoose.model("Wishlist", wishlistSchema);
