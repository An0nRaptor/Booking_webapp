import express from "express";
import multer from "multer";
import { connectDB } from "./db.js";
import { HttpError } from "./lib.js";
import auth from "./routes/auth.js";
import photos from "./routes/photos.js";
import places from "./routes/places.js";
import bookings from "./routes/bookings.js";
import reviews from "./routes/reviews.js";
import wishlists from "./routes/wishlists.js";
import inbox from "./routes/inbox.js";
import host from "./routes/host.js";
import demo from "./routes/demo.js";

const app = express();
app.disable("x-powered-by");

// On Netlify the function sees /.netlify/functions/api/...; locally it's /api/...
app.use((req, _res, next) => {
    req.url = req.url.replace(/^\/\.netlify\/functions\/api/, "/api");
    next();
});
app.use(express.json({ limit: "1mb" }));

// Every route needs the database; connect lazily and reuse.
app.use(async (_req, _res, next) => {
    try {
        await connectDB();
        next();
    } catch (err) {
        next(err);
    }
});

for (const router of [auth, photos, places, bookings, reviews, wishlists, inbox, host, demo]) {
    app.use("/api", router);
}

// ---------- Fallbacks ----------

app.use("/api", (_req, _res, next) => next(new HttpError(404, "Not found.")));

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
        const message = err.code === "LIMIT_FILE_SIZE" ? "Each photo must be under 5 MB." : err.message;
        return res.status(400).json({ error: message });
    }
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? "Something went wrong on our side. Please try again." : err.message });
});

export default app;
