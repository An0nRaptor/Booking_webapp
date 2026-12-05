import { useEffect, useState } from "react";
import { Star, MessageCircleReply } from "lucide-react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { ASPECTS, formatDate, plural } from "../lib.js";
import { Avatar, ErrorBox, Modal, Spinner } from "./ui.jsx";

export function Stars({ value, className = "h-3 w-3" }) {
    return (
        <span className="inline-flex gap-0.5" aria-label={`${value} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map(n => (
                <Star key={n} className={`${className} ${n <= Math.round(value) ? "fill-slate-900 text-slate-900" : "fill-slate-200 text-slate-200"}`} aria-hidden="true" />
            ))}
        </span>
    );
}

function HostReplyForm({ review, onSaved }) {
    const [text, setText] = useState("");
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    if (!open) {
        return (
            <button onClick={() => setOpen(true)} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold underline">
                <MessageCircleReply className="h-4 w-4" /> Reply as host
            </button>
        );
    }
    const submit = async e => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
            onSaved(await api(`/reviews/${review._id}/reply`, { method: "PUT", body: { text } }));
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };
    return (
        <form onSubmit={submit} className="mt-3 space-y-2">
            <textarea className="input min-h-[80px]" autoFocus maxLength={1000} value={text} onChange={e => setText(e.target.value)} placeholder="Thank your guest or respond to their feedback. Replies are public." />
            <ErrorBox>{error}</ErrorBox>
            <div className="flex gap-2">
                <button className="btn-primary px-4 py-2" disabled={busy || !text.trim()}>{busy ? <Spinner className="h-4 w-4" /> : "Post reply"}</button>
                <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            </div>
        </form>
    );
}

export function ReviewItem({ review, isHost, hostName, onChange, clamp = true }) {
    const [expanded, setExpanded] = useState(false);
    const long = review.comment.length > 180;
    return (
        <article>
            <div className="flex items-center gap-3">
                <Avatar name={review.author?.name} className="h-11 w-11 text-base" />
                <div>
                    <h3 className="text-base">{review.author?.name || "A guest"}</h3>
                    <p className="text-xs text-slate-500">
                        {review.author?.createdAt ? `On TravelNest since ${new Date(review.author.createdAt).getFullYear()}` : "Guest"}
                    </p>
                </div>
            </div>
            <p className="mt-3 flex items-center gap-2 text-sm">
                <Stars value={review.overall} />
                <span className="font-semibold">·</span>
                <span className="text-slate-600">{formatDate(review.createdAt, { day: undefined })}</span>
            </p>
            <p className={`mt-2 leading-relaxed text-slate-700 ${clamp && long && !expanded ? "line-clamp-3" : ""}`}>{review.comment}</p>
            {clamp && long && !expanded && (
                <button onClick={() => setExpanded(true)} className="mt-1 text-sm font-semibold underline">Show more</button>
            )}
            {review.hostReply?.text ? (
                <div className="mt-3 border-l-2 border-slate-200 pl-4 text-sm">
                    <p className="font-semibold">Response from {hostName || "the host"}</p>
                    <p className="mt-1 text-slate-600">{review.hostReply.text}</p>
                </div>
            ) : (
                isHost && <HostReplyForm review={review} onSaved={onChange} />
            )}
        </article>
    );
}

export function RatingSummary({ rating }) {
    return (
        <div>
            <h2 className="flex items-center gap-2 text-2xl">
                <Star className="h-6 w-6 fill-current" aria-hidden="true" />
                {rating.avg.toFixed(2)} · {plural(rating.count, "review")}
            </h2>
            <dl className="mt-6 grid gap-x-12 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                {ASPECTS.map(a => (
                    <div key={a.id} className="flex items-center gap-4 text-sm">
                        <dt className="w-32 flex-none text-slate-700">{a.label}</dt>
                        <dd className="flex flex-1 items-center gap-3">
                            <span className="h-1 flex-1 overflow-hidden rounded-full bg-slate-200">
                                <span className="block h-full rounded-full bg-slate-900" style={{ width: `${((rating[a.id] || 0) / 5) * 100}%` }} />
                            </span>
                            <span className="w-7 text-right font-semibold tabular-nums">{(rating[a.id] || 0).toFixed(1)}</span>
                        </dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

export default function Reviews({ place }) {
    const { user } = useAuth();
    const [data, setData] = useState(null);
    const [all, setAll] = useState(null);
    const [open, setOpen] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const isHost = user && String(place.owner?._id || place.owner) === String(user.id);
    const hostName = place.owner?.name;

    useEffect(() => {
        api(`/places/${place._id}/reviews`).then(setData).catch(() => setData({ items: [], total: 0 }));
    }, [place._id]);

    const replace = updated => {
        const swap = list => list?.map(r => (r._id === updated._id ? { ...r, hostReply: updated.hostReply } : r));
        setData(d => ({ ...d, items: swap(d.items) }));
        setAll(a => (a ? { ...a, items: swap(a.items) } : a));
    };

    const openAll = async () => {
        setOpen(true);
        if (!all) setAll({ ...data });
    };
    const more = async () => {
        setLoadingMore(true);
        const next = await api(`/places/${place._id}/reviews?page=${all.page + 1}`).catch(() => null);
        if (next) setAll(a => ({ ...next, items: [...a.items, ...next.items] }));
        setLoadingMore(false);
    };

    if (!place.rating?.count) {
        return (
            <section id="reviews" className="border-b border-slate-200 py-10">
                <h2 className="flex items-center gap-2 text-2xl"><Star className="h-6 w-6" /> No reviews yet</h2>
                <p className="mt-2 text-slate-600">Guests can review this place after their stay.</p>
            </section>
        );
    }

    return (
        <section id="reviews" className="scroll-mt-28 border-b border-slate-200 py-10">
            <RatingSummary rating={place.rating} />
            {!data ? (
                <div className="mt-10 grid gap-10 md:grid-cols-2">
                    {[0, 1].map(i => <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-100" />)}
                </div>
            ) : (
                <>
                    <div className="mt-10 grid gap-x-16 gap-y-10 md:grid-cols-2">
                        {data.items.slice(0, 6).map(r => <ReviewItem key={r._id} review={r} isHost={isHost} hostName={hostName} onChange={replace} />)}
                    </div>
                    {data.total > 6 && (
                        <button onClick={openAll} className="btn-secondary mt-10">Show all {data.total} reviews</button>
                    )}
                </>
            )}
            <Modal open={open} onClose={() => setOpen(false)} title={`${plural(place.rating.count, "review")}`} size="max-w-3xl">
                <div className="space-y-10">
                    {all?.items.map(r => <ReviewItem key={r._id} review={r} isHost={isHost} hostName={hostName} onChange={replace} clamp={false} />)}
                </div>
                {all && all.page < all.pages && (
                    <button onClick={more} disabled={loadingMore} className="btn-secondary mt-8 w-full">
                        {loadingMore ? <Spinner /> : "Show more reviews"}
                    </button>
                )}
            </Modal>
        </section>
    );
}
