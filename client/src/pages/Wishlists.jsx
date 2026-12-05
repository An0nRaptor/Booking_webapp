import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Heart, ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { api } from "../api.js";
import { plural, thumb } from "../lib.js";
import { useWishlists } from "../wishlists.jsx";
import { useToast } from "../toast.jsx";
import PlaceCard from "../components/PlaceCard.jsx";
import { EmptyState, ErrorBox, Modal, PageLoader, Spinner } from "../components/ui.jsx";

// A 2x2 mosaic of the newest saves.
function Covers({ covers }) {
    const cells = [0, 1, 2, 3];
    return (
        <span className="grid aspect-square grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden rounded-2xl bg-slate-100 shadow-sm">
            {covers.length === 0 ? (
                <Heart className="col-span-2 row-span-2 m-auto h-8 w-8 text-slate-300" />
            ) : covers.length < 4 ? (
                <img src={thumb(covers[0])} alt="" className="col-span-2 row-span-2 h-full w-full object-cover" loading="lazy" />
            ) : (
                cells.map(i => <img key={i} src={thumb(covers[i])} alt="" className="h-full w-full object-cover" loading="lazy" />)
            )}
        </span>
    );
}

export function WishlistIndex() {
    const { lists, reload } = useWishlists();
    const [ready, setReady] = useState(false);
    useEffect(() => {
        reload().finally(() => setReady(true));
    }, [reload]);

    if (!ready && !lists.length) return <PageLoader />;
    return (
        <div>
            <h1 className="mb-6 text-2xl">Wishlists</h1>
            {lists.length === 0 ? (
                <EmptyState icon={Heart} title="Create your first wishlist" action={<Link to="/search" className="btn-primary">Explore stays</Link>}>
                    Tap the heart on any stay to save it for later.
                </EmptyState>
            ) : (
                <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                    {lists.map(l => (
                        <Link key={l._id} to={`/account/wishlists/${l._id}`} className="group">
                            <span className="block transition group-hover:opacity-90">
                                <Covers covers={l.covers} />
                            </span>
                            <span className="mt-2 block truncate font-semibold">{l.name}</span>
                            <span className="text-sm text-slate-500">{plural(l.count, "saved stay")}</span>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}

export function WishlistDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const { saved, reload } = useWishlists();
    const [list, setList] = useState(null);
    const [error, setError] = useState("");
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);

    useEffect(() => {
        api(`/wishlists/${id}`).then(setList).catch(err => setError(err.message));
    }, [id]);

    // Un-hearting a card here removes it from the page as well.
    const places = list?.places.filter(p => saved.has(String(p._id))) || [];

    const rename = async e => {
        e.preventDefault();
        setBusy(true);
        try {
            const updated = await api(`/wishlists/${id}`, { method: "PATCH", body: { name } });
            setList(l => ({ ...l, name: updated.name }));
            reload();
            setEditing(false);
        } catch (err) {
            toast(err.message, { tone: "error" });
        }
        setBusy(false);
    };
    const remove = async () => {
        setBusy(true);
        try {
            await api(`/wishlists/${id}`, { method: "DELETE" });
            await reload();
            toast(`Deleted ${list.name}`);
            navigate("/account/wishlists");
        } catch (err) {
            toast(err.message, { tone: "error" });
            setBusy(false);
        }
    };

    if (error) return <ErrorBox>{error}</ErrorBox>;
    if (!list) return <PageLoader />;

    return (
        <div>
            <Link to="/account/wishlists" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
                <ArrowLeft className="h-4 w-4" /> Wishlists
            </Link>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl">{list.name}</h1>
                    <p className="text-slate-500">{plural(places.length, "saved stay")}</p>
                </div>
                <div className="flex gap-1">
                    <button className="btn-ghost" onClick={() => { setName(list.name); setEditing(true); }}><Pencil className="h-4 w-4" /> Rename</button>
                    <button className="btn-ghost text-red-600 hover:bg-red-50" onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" /> Delete</button>
                </div>
            </div>
            {places.length === 0 ? (
                <EmptyState icon={Heart} title="Nothing saved yet" action={<Link to="/search" className="btn-primary">Explore stays</Link>}>
                    Tap the heart on any stay to add it to this wishlist.
                </EmptyState>
            ) : (
                <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {places.map(p => <PlaceCard key={p._id} place={p} />)}
                </div>
            )}

            <Modal open={editing} onClose={() => setEditing(false)} title="Rename wishlist">
                <form onSubmit={rename}>
                    <input className="input" autoFocus required maxLength={50} value={name} onChange={e => setName(e.target.value)} aria-label="Name" />
                    <button className="btn-primary mt-4 w-full" disabled={busy || !name.trim()}>{busy ? <Spinner /> : "Save"}</button>
                </form>
            </Modal>
            <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this wishlist?">
                <p className="text-slate-600">“{list.name}” will be permanently deleted. The stays themselves aren’t affected.</p>
                <div className="mt-6 flex justify-end gap-2">
                    <button className="btn-ghost" onClick={() => setConfirmDelete(false)}>Cancel</button>
                    <button className="btn bg-red-600 text-white hover:bg-red-700" onClick={remove} disabled={busy}>{busy ? <Spinner /> : "Delete"}</button>
                </div>
            </Modal>
        </div>
    );
}
