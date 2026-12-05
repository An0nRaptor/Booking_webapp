import { useState } from "react";
import { Star } from "lucide-react";
import { api } from "../api.js";
import { ASPECTS } from "../lib.js";
import { ErrorBox, Spinner } from "./ui.jsx";

const WORDS = ["", "Terrible", "Poor", "Okay", "Good", "Great"];

// Radio-group stars: keyboard users get arrow keys for free.
function StarInput({ id, label, value, onChange }) {
    const [hover, setHover] = useState(0);
    const shown = hover || value;
    return (
        <fieldset className="flex items-center justify-between gap-4">
            <legend className="sr-only">{label}</legend>
            <span className="w-32 text-sm font-medium" aria-hidden="true">{label}</span>
            <span className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
                {[1, 2, 3, 4, 5].map(n => (
                    <label key={n} className="cursor-pointer p-0.5" onMouseEnter={() => setHover(n)}>
                        <input type="radio" name={id} value={n} checked={value === n} onChange={() => onChange(n)} className="peer sr-only" />
                        <Star className={`h-7 w-7 rounded transition peer-focus-visible:ring-2 peer-focus-visible:ring-slate-900 ${n <= shown ? "fill-amber-400 text-amber-400" : "fill-slate-100 text-slate-300"}`} aria-hidden="true" />
                        <span className="sr-only">{n} star{n > 1 ? "s" : ""}</span>
                    </label>
                ))}
            </span>
            <span className="w-16 text-right text-xs text-slate-500">{WORDS[shown]}</span>
        </fieldset>
    );
}

export default function ReviewForm({ bookingId, placeTitle, onDone }) {
    const [ratings, setRatings] = useState({});
    const [comment, setComment] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const complete = ASPECTS.every(a => ratings[a.id]);

    const submit = async e => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
            onDone(await api(`/bookings/${bookingId}/review`, { method: "POST", body: { ratings, comment } }));
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} className="card space-y-5 p-6">
            <div>
                <h2 className="text-xl">How was your stay?</h2>
                <p className="text-sm text-slate-500">Your review of {placeTitle} is shown publicly with your first name.</p>
            </div>
            <div className="space-y-2">
                {ASPECTS.map(a => (
                    <StarInput key={a.id} id={`rate-${a.id}`} label={a.label} value={ratings[a.id] || 0} onChange={n => setRatings(r => ({ ...r, [a.id]: n }))} />
                ))}
            </div>
            <label className="block">
                <span className="label">Tell future guests about it</span>
                <textarea className="input min-h-[120px]" maxLength={2000} value={comment} onChange={e => setComment(e.target.value)} placeholder="What did you love? What could be better?" />
                <span className="mt-1 block text-right text-xs text-slate-500">{comment.length}/2000</span>
            </label>
            <ErrorBox>{error}</ErrorBox>
            <button className="btn-primary" disabled={busy || !complete || comment.trim().length < 10}>
                {busy ? <Spinner /> : "Post review"}
            </button>
        </form>
    );
}
