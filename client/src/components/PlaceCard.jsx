import { memo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { money } from "../lib.js";
import { HeartButton } from "../wishlists.jsx";
import { PlacePhoto, RatingBadge } from "./ui.jsx";

// Card with a small photo carousel (thumbnails only; the next photo loads
// when the arrow is clicked), a wishlist heart and the rating.
function PlaceCard({ place, onHover, priority = false, nights = 0, total, linkSearch = "" }) {
    const photos = place.photos?.length ? place.photos : [null];
    const [i, setI] = useState(0);
    const go = (e, d) => {
        e.preventDefault();
        e.stopPropagation();
        setI(n => (n + d + photos.length) % photos.length);
    };
    const arrow =
        "absolute top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow transition hover:scale-105 hover:bg-white group-hover:flex";

    return (
        <Link
            to={`/place/${place._id}${linkSearch}`}
            className="group block focus:outline-none"
            onMouseEnter={() => onHover?.(place._id)}
            onMouseLeave={() => onHover?.(null)}
            onFocus={() => onHover?.(place._id)}
        >
            <div className="relative aspect-[20/19] overflow-hidden rounded-2xl bg-slate-100 ring-brand-500 ring-offset-2 group-focus-visible:ring-2">
                <PlacePhoto src={photos[i]} alt={place.title} thumb priority={priority && i === 0} className="h-full w-full transition duration-500 group-hover:scale-[1.03]" />
                <HeartButton place={place} className="absolute right-2 top-2" />
                {photos.length > 1 && (
                    <>
                        {i > 0 && (
                            <button type="button" onClick={e => go(e, -1)} className={`${arrow} left-2`} aria-label="Previous photo">
                                <ChevronLeft className="h-4 w-4" />
                            </button>
                        )}
                        {i < photos.length - 1 && (
                            <button type="button" onClick={e => go(e, 1)} className={`${arrow} right-2`} aria-label="Next photo">
                                <ChevronRight className="h-4 w-4" />
                            </button>
                        )}
                        <span className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 gap-1" aria-hidden="true">
                            {photos.map((_, k) => (
                                <span key={k} className={`h-1.5 w-1.5 rounded-full transition ${k === i ? "bg-white" : "bg-white/55"}`} />
                            ))}
                        </span>
                    </>
                )}
            </div>
            <div className="mt-3 flex items-start justify-between gap-3">
                <h3 className="truncate text-[15px] font-semibold">{place.address}</h3>
                <RatingBadge rating={place.rating} className="flex-none" />
            </div>
            <p className="truncate text-[15px] text-slate-500">{place.title}</p>
            <p className="mt-1 text-[15px]">
                {nights > 0 && total ? (
                    <>
                        <span className="font-semibold">{money(total)}</span> <span className="text-slate-600">for {nights} night{nights > 1 ? "s" : ""}</span>
                    </>
                ) : (
                    <>
                        <span className="font-semibold">{money(place.price)}</span> <span className="text-slate-600">night</span>
                    </>
                )}
            </p>
        </Link>
    );
}

export default memo(PlaceCard);

export function CardSkeleton() {
    return (
        <div className="animate-pulse">
            <div className="aspect-[20/19] rounded-2xl bg-slate-200" />
            <div className="mt-3 h-4 w-2/3 rounded bg-slate-200" />
            <div className="mt-2 h-3 w-1/2 rounded bg-slate-100" />
            <div className="mt-2 h-3 w-1/4 rounded bg-slate-100" />
        </div>
    );
}
