import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        password: { type: String, required: true },
        // Private demo accounts, deleted with their data after 24 hours.
        isDemo: { type: Boolean, default: false }
    },
    { timestamps: true }
);

userSchema.index({ isDemo: 1, createdAt: 1 });

userSchema.methods.toPublic = function () {
    return { id: this._id, name: this.name, email: this.email, isDemo: this.isDemo, createdAt: this.createdAt };
};

export default mongoose.models.User || mongoose.model("User", userSchema);
