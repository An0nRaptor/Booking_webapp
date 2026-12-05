import { Router } from "express";
import Wishlist from "../models/Wishlist.js";
import Place from "../models/Place.js";
import { HttpError, assertId, requireAuth, route } from "../lib.js";
import { CARD_FIELDS } from "./places.js";

const router = Router();
router.use("/wishlists", requireAuth);

const cleanName = v => {
    const name = String(v || "").trim().slice(0, 50);
    if (!name) throw new HttpError(400, "Please name your wishlist.");
    return name;
};

async function ownList(req) {
    assertId(req.params.id, "Wishlist");
    const list = await Wishlist.findOne({ _id: req.params.id, user: req.userId });
    if (!list) throw new HttpError(404, "Wishlist not found.");
    return list;
}

async function assertPlace(id) {
    assertId(id, "Place");
    if (!(await Place.exists({ _id: id }))) throw new HttpError(404, "Place not found.");
}

// Every list with a cover photo, plus a flat map of saved place ids so hearts
// across the app can render without extra requests.
router.get("/wishlists", route(async (req, res) => {
    const lists = await Wishlist.find({ user: req.userId })
        .sort({ updatedAt: -1 })
        .populate("places", "photos")
        .lean();
    res.json(
        lists.map(l => ({
            _id: l._id,
            name: l.name,
            count: l.places.length,
            places: l.places.map(p => p._id),
            covers: l.places.slice(-4).reverse().map(p => p.photos?.[0]).filter(Boolean)
        }))
    );
}));

router.get("/wishlists/:id", route(async (req, res) => {
    const list = await ownList(req);
    const places = await Place.find({ _id: { $in: list.places } }, CARD_FIELDS).slice("photos", 5).lean();
    // Newest saves first.
    const order = new Map(list.places.map((id, i) => [String(id), i]));
    places.sort((a, b) => order.get(String(b._id)) - order.get(String(a._id)));
    res.json({ _id: list._id, name: list.name, places });
}));

router.post("/wishlists", route(async (req, res) => {
    const name = cleanName(req.body.name);
    if ((await Wishlist.countDocuments({ user: req.userId })) >= 30) throw new HttpError(400, "You can have up to 30 wishlists.");
    const places = [];
    if (req.body.place) {
        await assertPlace(req.body.place);
        places.push(req.body.place);
    }
    const list = await Wishlist.create({ user: req.userId, name, places });
    res.status(201).json(list);
}));

router.patch("/wishlists/:id", route(async (req, res) => {
    const list = await ownList(req);
    list.name = cleanName(req.body.name);
    await list.save();
    res.json(list);
}));

router.delete("/wishlists/:id", route(async (req, res) => {
    const list = await ownList(req);
    await list.deleteOne();
    res.status(204).end();
}));

router.put("/wishlists/:id/places/:placeId", route(async (req, res) => {
    const list = await ownList(req);
    await assertPlace(req.params.placeId);
    if (list.places.length >= 200) throw new HttpError(400, "This wishlist is full.");
    await Wishlist.updateOne({ _id: list._id }, { $addToSet: { places: req.params.placeId } });
    res.status(204).end();
}));

router.delete("/wishlists/:id/places/:placeId", route(async (req, res) => {
    const list = await ownList(req);
    assertId(req.params.placeId, "Place");
    await Wishlist.updateOne({ _id: list._id }, { $pull: { places: req.params.placeId } });
    res.status(204).end();
}));

// Un-heart: removes the place from every list at once.
router.delete("/wishlists/saved/:placeId", route(async (req, res) => {
    assertId(req.params.placeId, "Place");
    await Wishlist.updateMany({ user: req.userId }, { $pull: { places: req.params.placeId } });
    res.status(204).end();
}));

export default router;
