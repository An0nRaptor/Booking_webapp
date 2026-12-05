import mongoose from "mongoose";
import Place from "./models/Place.js";
import Review, { ASPECTS } from "./models/Review.js";

// Prior for the Bayesian "Recommended" score: a new place starts near 4.5
// instead of jumping to the top with a single 5-star review.
const PRIOR_MEAN = 4.5;
const PRIOR_WEIGHT = 3;
// Unreviewed places sit just below proven ones in "Recommended".
export const NEW_SCORE = 4.2;

const round1 = n => Math.round(n * 100) / 100;

export async function refreshRating(placeId) {
    const id = new mongoose.Types.ObjectId(String(placeId));
    const [agg] = await Review.aggregate([
        { $match: { place: id } },
        {
            $group: {
                _id: null,
                count: { $sum: 1 },
                avg: { $avg: "$overall" },
                ...Object.fromEntries(ASPECTS.map(a => [a, { $avg: `$ratings.${a}` }]))
            }
        }
    ]);
    const rating = agg
        ? {
              count: agg.count,
              avg: round1(agg.avg),
              score: round1((agg.avg * agg.count + PRIOR_MEAN * PRIOR_WEIGHT) / (agg.count + PRIOR_WEIGHT)),
              ...Object.fromEntries(ASPECTS.map(a => [a, round1(agg[a])]))
          }
        : { count: 0, avg: 0, score: NEW_SCORE };
    await Place.updateOne({ _id: id }, { $set: { rating } });
    return rating;
}
