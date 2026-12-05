import mongoose from "mongoose";

// Guest and host talk in one thread per booking.
const messageSchema = new mongoose.Schema(
    {
        booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true },
        sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        text: { type: String, required: true, trim: true, maxlength: 2000 },
        readAt: Date
    },
    { timestamps: true }
);

messageSchema.index({ booking: 1, createdAt: 1 });
messageSchema.index({ recipient: 1, readAt: 1 });

export default mongoose.models.Message || mongoose.model("Message", messageSchema);
