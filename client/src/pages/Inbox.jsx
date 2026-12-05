import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, MessageSquare, Send, Check, CheckCheck } from "lucide-react";
import { api } from "../api.js";
import { useUnread } from "../inbox.jsx";
import { useAuth } from "../auth.jsx";
import { formatDate, money, plural, nightsBetween, timeAgo, thumb } from "../lib.js";
import { Avatar, EmptyState, ErrorBox, PageLoader, Spinner } from "../components/ui.jsx";

const THREAD_POLL_MS = 8000;

function ThreadList({ threads, activeId }) {
    if (!threads.length) {
        return (
            <EmptyState icon={MessageSquare} title="No messages yet">
                Message a host from any of your trips, and guests’ messages about your listings show up here too.
            </EmptyState>
        );
    }
    return (
        <ul className="divide-y divide-slate-100">
            {threads.map(t => (
                <li key={t.booking}>
                    <Link
                        to={`/account/inbox/${t.booking}`}
                        className={`flex gap-3 rounded-xl px-3 py-3 transition hover:bg-slate-50 ${String(t.booking) === activeId ? "bg-slate-100" : ""}`}
                    >
                        <span className="relative flex-none">
                            <Avatar name={t.with || "?"} className="h-12 w-12 text-lg" />
                            {t.place.photo && <img src={thumb(t.place.photo)} alt="" className="absolute -bottom-1 -right-1 h-6 w-6 rounded-md border-2 border-white object-cover" />}
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="flex items-baseline justify-between gap-2">
                                <span className={`truncate ${t.unread ? "font-bold" : "font-semibold"}`}>{t.with}</span>
                                <span className="flex-none text-xs text-slate-500">{timeAgo(t.last.at)}</span>
                            </span>
                            <span className="block truncate text-xs text-slate-500">
                                {t.role === "host" ? "Guest" : "Host"} · {t.place.title}
                            </span>
                            <span className={`mt-0.5 flex items-center gap-2 text-sm ${t.unread ? "font-semibold text-slate-900" : "text-slate-600"}`}>
                                <span className="truncate">{t.last.mine ? "You: " : ""}{t.last.text}</span>
                                {t.unread > 0 && <span className="ml-auto flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-brand-500 px-1 text-[11px] font-bold text-white">{t.unread}</span>}
                            </span>
                        </span>
                    </Link>
                </li>
            ))}
        </ul>
    );
}

function Conversation({ bookingId, onActivity }) {
    const { user } = useAuth();
    const [thread, setThread] = useState(null);
    const [error, setError] = useState("");
    const [text, setText] = useState("");
    const [sending, setSending] = useState(false);
    const listRef = useRef(null);
    const count = thread?.messages.length;

    const load = useCallback(
        () =>
            api(`/bookings/${bookingId}/messages`)
                .then(t => {
                    setThread(t);
                    onActivity();
                })
                .catch(err => setError(err.message)),
        [bookingId, onActivity]
    );

    useEffect(() => {
        setThread(null);
        setError("");
        load();
        const timer = setInterval(() => document.visibilityState === "visible" && load(), THREAD_POLL_MS);
        return () => clearInterval(timer);
    }, [load]);

    // Stick to the newest message.
    useLayoutEffect(() => {
        if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    }, [count]);

    const send = async e => {
        e.preventDefault();
        const body = text.trim();
        if (!body) return;
        setSending(true);
        setText("");
        // Optimistic bubble, replaced by the saved one.
        const temp = { _id: `tmp${Date.now()}`, text: body, at: new Date().toISOString(), mine: true, pending: true };
        setThread(t => ({ ...t, messages: [...t.messages, temp] }));
        try {
            const saved = await api(`/bookings/${bookingId}/messages`, { method: "POST", body: { text: body } });
            setThread(t => ({ ...t, messages: t.messages.map(m => (m._id === temp._id ? saved : m)) }));
            onActivity();
        } catch (err) {
            setThread(t => ({ ...t, messages: t.messages.filter(m => m._id !== temp._id) }));
            setText(body);
            setError(err.message);
        }
        setSending(false);
    };

    if (error && !thread) return <ErrorBox>{error}</ErrorBox>;
    if (!thread) return <PageLoader />;
    const b = thread.booking;
    const nights = nightsBetween(b.checkIn, b.checkOut);

    // Group bubbles by day for date separators.
    let lastDay = "";

    return (
        <div className="grid h-full min-h-0 gap-6 xl:grid-cols-[1fr_260px]">
            <div className="flex min-h-0 flex-col rounded-2xl border border-slate-200">
                <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
                    <Link to="/account/inbox" className="rounded-full p-1.5 hover:bg-slate-100 lg:hidden" aria-label="Back to messages"><ArrowLeft className="h-5 w-5" /></Link>
                    <Avatar name={thread.with.name || "?"} className="h-9 w-9 text-sm" />
                    <div className="min-w-0">
                        <p className="truncate font-semibold">{thread.with.name}</p>
                        <p className="truncate text-xs text-slate-500">{thread.role === "host" ? "Your guest" : "Your host"} · {b.place.title}</p>
                    </div>
                </div>
                <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-4" aria-live="polite">
                    {thread.messages.length === 0 && (
                        <p className="py-10 text-center text-sm text-slate-500">
                            Say hello{thread.role === "guest" ? ", ask about check-in or anything else about your stay." : " and share anything your guest should know."}
                        </p>
                    )}
                    {thread.messages.map(m => {
                        const day = formatDate(m.at, { weekday: "short" });
                        const sep = day !== lastDay;
                        lastDay = day;
                        return (
                            <div key={m._id}>
                                {sep && <p className="my-3 text-center text-xs font-medium text-slate-400">{day}</p>}
                                <div className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
                                    <div className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm leading-relaxed ${m.mine ? "rounded-br-md bg-slate-900 text-white" : "rounded-bl-md bg-slate-100 text-slate-900"} ${m.pending ? "opacity-60" : ""}`}>
                                        <p className="whitespace-pre-line break-words">{m.text}</p>
                                        <p className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${m.mine ? "text-white/60" : "text-slate-500"}`}>
                                            {new Date(m.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                                            {m.mine && (m.read ? <CheckCheck className="h-3 w-3" aria-label="Read" /> : <Check className="h-3 w-3" aria-label="Sent" />)}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
                <form onSubmit={send} className="flex items-end gap-2 border-t border-slate-200 p-3">
                    <label className="sr-only" htmlFor="msg">Message</label>
                    <textarea
                        id="msg"
                        rows={1}
                        maxLength={2000}
                        value={text}
                        onChange={e => setText(e.target.value)}
                        onKeyDown={e => {
                            if (e.key === "Enter" && !e.shiftKey) send(e);
                        }}
                        placeholder={`Message ${thread.with.name?.split(" ")[0] || ""}`}
                        className="input max-h-32 min-h-[44px] resize-none py-2.5"
                    />
                    <button className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-brand-500 text-white transition hover:bg-brand-600 disabled:opacity-40" disabled={sending || !text.trim()} aria-label="Send">
                        {sending ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                    </button>
                </form>
                <ErrorBox className="mx-3 mb-3">{error}</ErrorBox>
            </div>
            <aside className="hidden xl:block">
                <div className="card overflow-hidden">
                    {b.place.photo && <img src={thumb(b.place.photo)} alt="" className="aspect-[4/3] w-full object-cover" />}
                    <div className="space-y-1 p-4 text-sm">
                        <p className="font-semibold">{b.place.title}</p>
                        <p className="text-slate-500">{b.place.address}</p>
                        <p className="pt-2 text-slate-700">{formatDate(b.checkIn)} → {formatDate(b.checkOut)}</p>
                        <p className="text-slate-700">{plural(nights, "night")} · {plural(b.numberOfGuests, "guest")}</p>
                        <p className="font-semibold">{money(b.price)}</p>
                        <Link to={thread.role === "guest" ? `/account/trips/${b._id}` : `/place/${b.place._id}`} className="inline-block pt-2 font-semibold underline">
                            {thread.role === "guest" ? "Trip details" : "View listing"}
                        </Link>
                        {thread.role === "host" && user && <p className="pt-1 text-xs text-slate-500">Reservation for {thread.with.name}</p>}
                    </div>
                </div>
            </aside>
        </div>
    );
}

export default function Inbox() {
    const { bookingId } = useParams();
    const { refresh } = useUnread();
    const [threads, setThreads] = useState(null);
    const [error, setError] = useState("");

    const loadThreads = useCallback(() => api("/inbox").then(setThreads).catch(err => setError(err.message)), []);

    useEffect(() => {
        loadThreads();
    }, [loadThreads]);

    // Opening or sending in a thread changes unread counts and ordering.
    const onActivity = useCallback(() => {
        refresh();
        loadThreads();
    }, [refresh, loadThreads]);

    if (error) return <ErrorBox>{error}</ErrorBox>;
    if (!threads) return <PageLoader />;

    return (
        <div className="grid gap-6 lg:h-[calc(100vh-15rem)] lg:min-h-[520px] lg:grid-cols-[340px_1fr]">
            <section className={`${bookingId ? "hidden lg:block" : ""} min-h-0 overflow-y-auto`}>
                <h1 className="mb-3 px-3 text-2xl">Messages</h1>
                <ThreadList threads={threads} activeId={bookingId} />
            </section>
            <section className={`${bookingId ? "" : "hidden lg:flex"} h-[calc(100vh-12rem)] min-h-0 lg:h-auto`}>
                {bookingId ? (
                    <Conversation key={bookingId} bookingId={bookingId} onActivity={onActivity} />
                ) : (
                    <div className="flex w-full items-center justify-center rounded-2xl border border-dashed border-slate-300 text-sm text-slate-500">
                        Select a conversation
                    </div>
                )}
            </section>
        </div>
    );
}
