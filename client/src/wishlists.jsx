import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Heart, Plus } from "lucide-react";
import { api } from "./api.js";
import { useAuth } from "./auth.jsx";
import { useToast } from "./toast.jsx";
import { plural, thumb } from "./lib.js";
import { ErrorBox, Modal, Spinner } from "./components/ui.jsx";

const WishlistContext = createContext(null);

// Knows which places are saved (for every heart on the page) and owns the
// "Save to wishlist" dialog.
export function WishlistProvider({ children }) {
    const { user } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();
    const location = useLocation();
    const [lists, setLists] = useState([]);
    const [saving, setSaving] = useState(null); // the place being saved

    const reload = useCallback(() => api("/wishlists").then(setLists).catch(() => {}), []);

    useEffect(() => {
        if (user) reload();
        else setLists([]);
    }, [user, reload]);

    const saved = useMemo(() => new Set(lists.flatMap(l => l.places.map(String))), [lists]);

    const toggle = useCallback(
        async place => {
            if (!user) {
                navigate("/login", { state: { from: location.pathname + location.search } });
                return;
            }
            if (!saved.has(String(place._id))) {
                setSaving(place);
                return;
            }
            // Optimistic un-heart; put it back if the request fails.
            const before = lists;
            setLists(ls => ls.map(l => ({ ...l, places: l.places.filter(p => String(p) !== String(place._id)), count: l.places.includes(place._id) ? l.count - 1 : l.count })));
            try {
                await api(`/wishlists/saved/${place._id}`, { method: "DELETE" });
                toast("Removed from your wishlists");
            } catch (err) {
                setLists(before);
                toast(err.message, { tone: "error" });
            }
        },
        [user, saved, lists, navigate, location, toast]
    );

    const value = useMemo(() => ({ lists, saved, toggle, reload }), [lists, saved, toggle, reload]);

    return (
        <WishlistContext.Provider value={value}>
            {children}
            {saving && (
                <SaveDialog
                    place={saving}
                    lists={lists}
                    onClose={() => setSaving(null)}
                    onSaved={list => {
                        setSaving(null);
                        reload();
                        toast(`Saved to ${list.name}`, { link: { to: `/account/wishlists/${list._id}`, label: "View" } });
                    }}
                />
            )}
        </WishlistContext.Provider>
    );
}

function SaveDialog({ place, lists, onClose, onSaved }) {
    // Until the user picks, follow the lists: they may still be loading when
    // the dialog opens, and the form shouldn't stick once they arrive.
    const [choice, setChoice] = useState(null);
    const creating = choice ?? lists.length === 0;
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const run = async action => {
        setBusy(true);
        setError("");
        try {
            onSaved(await action());
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };

    const addTo = list => run(() => api(`/wishlists/${list._id}/places/${place._id}`, { method: "PUT" }).then(() => list));
    const create = e => {
        e.preventDefault();
        run(() => api("/wishlists", { method: "POST", body: { name, place: place._id } }));
    };

    return (
        <Modal open onClose={onClose} title={creating ? "Create a wishlist" : "Save to a wishlist"}>
            <ErrorBox className="mb-4">{error}</ErrorBox>
            {creating ? (
                <form onSubmit={create}>
                    <label className="block">
                        <span className="label">Name</span>
                        <input className="input" autoFocus required maxLength={50} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Monsoon in Kerala" />
                        <span className="mt-1 block text-right text-xs text-slate-500">{name.length}/50</span>
                    </label>
                    <div className="mt-4 flex justify-between gap-3">
                        {lists.length > 0 ? <button type="button" className="btn-ghost" onClick={() => setChoice(false)}>Back</button> : <span />}
                        <button type="submit" className="btn-primary min-w-[110px]" disabled={busy || !name.trim()}>{busy ? <Spinner /> : "Create"}</button>
                    </div>
                </form>
            ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    {lists.map(l => (
                        <button key={l._id} disabled={busy} onClick={() => addTo(l)} className="group text-left disabled:opacity-60">
                            <span className="block aspect-square overflow-hidden rounded-2xl bg-slate-100 shadow-sm ring-slate-900 transition group-hover:ring-2">
                                {l.covers[0] ? <img src={thumb(l.covers[0])} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Heart className="m-auto mt-[38%] h-6 w-6 text-slate-300" />}
                            </span>
                            <span className="mt-2 block truncate text-sm font-semibold">{l.name}</span>
                            <span className="block text-xs text-slate-500">{plural(l.count, "saved stay")}</span>
                        </button>
                    ))}
                    <button onClick={() => setChoice(true)} className="group text-left">
                        <span className="flex aspect-square items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 text-slate-500 transition group-hover:border-slate-900 group-hover:text-slate-900">
                            <Plus className="h-7 w-7" />
                        </span>
                        <span className="mt-2 block text-sm font-semibold">New wishlist</span>
                    </button>
                </div>
            )}
        </Modal>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useWishlists = () => useContext(WishlistContext);

export function HeartButton({ place, className = "" }) {
    const { saved, toggle } = useWishlists();
    const on = saved.has(String(place._id));
    return (
        <button
            type="button"
            onClick={e => {
                e.preventDefault();
                e.stopPropagation();
                toggle(place);
            }}
            aria-pressed={on}
            aria-label={on ? `Remove ${place.title} from wishlists` : `Save ${place.title} to a wishlist`}
            className={`group/heart rounded-full p-1.5 transition active:scale-90 ${className}`}
        >
            <Heart
                className={`h-6 w-6 drop-shadow transition ${on ? "fill-brand-500 text-white" : "fill-black/40 text-white group-hover/heart:scale-110"}`}
                strokeWidth={2}
            />
        </button>
    );
}
