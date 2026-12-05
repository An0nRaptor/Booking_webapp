import { Router } from "express";
import mongoose from "mongoose";
import multer from "multer";
import { photoBucket } from "../db.js";
import { HttpError, isId, requireAuth, route } from "../lib.js";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const router = Router();

// Stores one image in GridFS. `thumb` is the id of a smaller copy for cards.
export function savePhoto(buffer, contentType, filename, metadata = {}) {
    return new Promise((resolve, reject) => {
        const stream = photoBucket().openUploadStream(filename || "photo", {
            metadata: { contentType, ...metadata }
        });
        stream.on("error", reject);
        stream.on("finish", () => resolve(stream.id));
        stream.end(buffer);
    });
}

export const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PHOTO_BYTES, files: 20 },
    fileFilter: (_req, file, cb) =>
        cb(file.mimetype.startsWith("image/") ? null : new HttpError(400, "Only image files are allowed."), true)
});

// `photos[i]` is the full image; the optional `thumbs[i]` is its card-size
// copy, made in the browser so the server needs no image library.
router.post(
    "/upload",
    requireAuth,
    upload.fields([{ name: "photos", maxCount: 10 }, { name: "thumbs", maxCount: 10 }]),
    route(async (req, res) => {
        const photos = req.files?.photos || [];
        const thumbs = req.files?.thumbs || [];
        if (!photos.length) throw new HttpError(400, "No photos received.");
        const urls = await Promise.all(
            photos.map(async (f, i) => {
                const owner = req.userId;
                const thumb = thumbs[i] ? await savePhoto(thumbs[i].buffer, thumbs[i].mimetype, `thumb-${f.originalname}`, { owner }) : undefined;
                const id = await savePhoto(f.buffer, f.mimetype, f.originalname, { owner, thumb });
                return `/api/photos/${id}`;
            })
        );
        res.status(201).json(urls);
    })
);

router.post("/upload-by-link", requireAuth, route(async (req, res) => {
    let url;
    try {
        url = new URL(String(req.body.link || ""));
    } catch {
        throw new HttpError(400, "That doesn't look like a valid link.");
    }
    if (!["http:", "https:"].includes(url.protocol)) throw new HttpError(400, "Only http(s) links are supported.");

    const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(8000) }).catch(() => null);
    const type = response?.headers.get("content-type") || "";
    if (!response?.ok || !type.startsWith("image/")) throw new HttpError(400, "Couldn't download an image from that link.");
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_PHOTO_BYTES) throw new HttpError(413, "That image is larger than 5 MB.");

    const id = await savePhoto(buffer, type, url.pathname.split("/").pop(), { owner: req.userId });
    res.status(201).json(`/api/photos/${id}`);
}));

async function sendPhoto(res, id) {
    const [file] = await photoBucket().find({ _id: id }).toArray();
    if (!file) throw new HttpError(404, "Photo not found.");
    const chunks = [];
    for await (const chunk of photoBucket().openDownloadStream(id)) chunks.push(chunk);
    res.set({
        "Content-Type": file.metadata?.contentType || "image/jpeg",
        // Photo ids never change content, so browsers can cache forever and
        // Netlify's CDN can serve repeats without waking the function.
        "Cache-Control": "public, max-age=31536000, immutable",
        "Netlify-CDN-Cache-Control": "public, durable, max-age=31536000, immutable"
    });
    res.send(Buffer.concat(chunks));
    return file;
}

const photoId = raw => {
    if (!isId(raw)) throw new HttpError(404, "Photo not found.");
    return new mongoose.Types.ObjectId(raw);
};

router.get("/photos/:id", route(async (req, res) => {
    await sendPhoto(res, photoId(req.params.id));
}));

// Card-size copy when one exists; otherwise the original.
router.get("/photos/:id/thumb", route(async (req, res) => {
    const id = photoId(req.params.id);
    const [file] = await photoBucket().find({ _id: id }, { projection: { metadata: 1 } }).toArray();
    if (!file) throw new HttpError(404, "Photo not found.");
    await sendPhoto(res, file.metadata?.thumb || id);
}));

export default router;
