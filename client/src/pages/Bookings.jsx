import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { CalendarDays, CheckCircle2, Moon, Users, Phone, ArrowLeft, MessageSquare, Star, Clock } from "lucide-react";
import { api } from "../api.js";
import { formatDate, hour, money, nightsBetween, plural } from "../lib.js";
import { EmptyState, ErrorBox, PageLoader, PlacePhoto, Spinner, Tabs } from "../components/ui.jsx";
import ReviewForm from "../components/ReviewForm.jsx";
import { Stars } from "../components/Reviews.jsx";

const isUpcoming = b => new Date(b.checkOut) > new Date();

function Stay({ booking }) {
    const nights = nightsBetween(booking.checkIn, booking.checkOut);
    return (
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" /> {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}</span>
            <span className="flex items-center gap-1.5"><Moon className="h-4 w-4" /> {plural(nights, "night")}</span>
        </span>
    );
}

export function MyBookings() {
    const [bookings, setBookings] = useState(null);
    const [error, setError] = useState("");
    const [tab, setTab] = useState("upcoming");

    useEffect(() => {
        api("/bookings").then(setBookings).catch(err => setError(err.message));
    }, []);

    if (error) return <ErrorBox>{error}</ErrorBox>;
    if (!bookings) return <PageLoader />;
    if (bookings.length === 0) {
        return (
            <EmptyState icon={CalendarDays} title="No trips booked yet" action={<Link to="/search" className="btn-primary">Find a stay</Link>}>
                When you reserve a stay, it shows up here.
            </EmptyState>
        );
    }

    const upcoming = bookings.filter(isUpcoming).reverse();
    const past = bookings.filter(b => !isUpcoming(b));
    const shown = tab === "upcoming" ? upcoming : past;
    const toReview = past.filter(b => !b.reviewed && b.place).length;

    return (
        <div>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl">Trips</h1>
                <Tabs
                    label="Trips"
                    value={tab}
                    onChange={setTab}
                    options={[
                        { value: "upcoming", label: "Upcoming", count: upcoming.length },
                        { value: "past", label: "Past", count: past.length }
                    ]}
                />
            </div>
            {tab === "upcoming" && toReview > 0 && (
                <button onClick={() => setTab("past")} className="mb-4 flex w-full items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-left text-sm font-medium text-amber-900">
                    <Star className="h-4 w-4" /> You have {plural(toReview, "stay")} to review.
                </button>
            )}
            {shown.length === 0 ? (
                <EmptyState icon={CalendarDays} title={tab === "upcoming" ? "No upcoming trips" : "No past trips yet"} action={tab === "upcoming" && <Link to="/search" className="btn-primary">Find a stay</Link>} />
            ) : (
                <div className="space-y-4">
                    {shown.map(b => (
                        <Link key={b._id} to={`/account/trips/${b._id}`} className="card flex gap-4 overflow-hidden transition hover:shadow-lg sm:gap-6">
                            <PlacePhoto src={b.place?.photos?.[0]} alt={b.place?.title || "Stay"} thumb className="w-32 flex-none sm:w-52" />
                            <div className="min-w-0 py-4 pr-4">
                                <span className={`mb-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${isUpcoming(b) ? "bg-emerald-50 text-emerald-700" : b.reviewed || !b.place ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-800"}`}>
                                    {isUpcoming(b) ? (new Date(b.checkIn) <= new Date() ? "Staying now" : "Upcoming") : b.reviewed || !b.place ? "Completed" : "Leave a review"}
                                </span>
                                <h2 className="truncate text-lg">{b.place?.title || "This place was removed"}</h2>
                                <p className="mb-3 truncate text-sm text-slate-500">{b.place?.address}</p>
                                <Stay booking={b} />
                                <p className="mt-2 font-semibold">{money(b.price)} total</p>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}

export function BookingDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { state } = useLocation();
    const [booking, setBooking] = useState(null);
    const [error, setError] = useState("");
    const [confirmCancel, setConfirmCancel] = useState(false);
    const [cancelling, setCancelling] = useState(false);

    useEffect(() => {
        api(`/bookings/${id}`).then(setBooking).catch(err => setError(err.message));
    }, [id]);

    const cancel = async () => {
        setCancelling(true);
        try {
            await api(`/bookings/${id}`, { method: "DELETE" });
            navigate("/account/trips");
        } catch (err) {
            setError(err.message);
            setCancelling(false);
        }
    };

    if (error && !booking) return <ErrorBox>{error}</ErrorBox>;
    if (!booking) return <PageLoader />;
    const place = booking.place;
    const upcoming = new Date(booking.checkIn) > new Date();
    const ended = new Date(booking.checkOut) <= new Date();

    return (
        <div className="mx-auto max-w-4xl">
            <Link to="/account/trips" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
                <ArrowLeft className="h-4 w-4" /> All trips
            </Link>
            {state?.justBooked && (
                <p className="mb-6 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 font-medium text-emerald-800">
                    <CheckCircle2 className="h-5 w-5" /> You’re booked! Here are your trip details.
                </p>
            )}
            <div className="grid gap-8 md:grid-cols-[1fr_280px]">
                <div>
                    <h1 className="text-2xl sm:text-3xl">{place?.title || "Removed listing"}</h1>
                    {place && <Link to={`/place/${place._id}`} className="mt-1 inline-block text-sm font-semibold underline">{place.address}</Link>}
                    <div className="mt-6">
                        <PlacePhoto src={place?.photos?.[0]} alt={place?.title || "Stay"} priority className="aspect-[16/9] w-full rounded-2xl" />
                    </div>
                </div>
                <aside className="space-y-4">
                    <div className="card space-y-3 p-5">
                        <Stay booking={booking} />
                        <p className="flex items-center gap-1.5 text-sm text-slate-600"><Users className="h-4 w-4" /> {plural(booking.numberOfGuests, "guest")}</p>
                        <p className="flex items-center gap-1.5 text-sm text-slate-600"><Phone className="h-4 w-4" /> {booking.name} · {booking.phone}</p>
                        {place && (
                            <p className="flex items-center gap-1.5 text-sm text-slate-600">
                                <Clock className="h-4 w-4" /> Check-in after {hour(place.checkIn)}, checkout by {hour(place.checkOut)}
                            </p>
                        )}
                        <div className="border-t border-slate-100 pt-3 text-sm">
                            {booking.nightsTotal ? (
                                <>
                                    <p className="flex justify-between text-slate-600"><span>Nights</span><span>{money(booking.nightsTotal)}</span></p>
                                    {booking.cleaningFee > 0 && <p className="flex justify-between text-slate-600"><span>Cleaning fee</span><span>{money(booking.cleaningFee)}</span></p>}
                                </>
                            ) : null}
                            <p className="mt-1 flex justify-between text-base font-semibold"><span>Total</span><span>{money(booking.price)}</span></p>
                        </div>
                    </div>
                    {place && (
                        <Link to={`/account/inbox/${booking._id}`} className="btn-secondary w-full">
                            <MessageSquare className="h-4 w-4" /> Message {place.owner?.name || "the host"}
                        </Link>
                    )}
                </aside>
            </div>

            {ended && place && (
                <div className="mt-10">
                    {booking.review ? (
                        <div className="card p-6">
                            <h2 className="text-lg">Your review</h2>
                            <p className="mt-2 flex items-center gap-2 text-sm"><Stars value={booking.review.overall} /> {formatDate(booking.review.createdAt)}</p>
                            <p className="mt-2 text-slate-700">{booking.review.comment}</p>
                            {booking.review.hostReply?.text && (
                                <div className="mt-3 border-l-2 border-slate-200 pl-4 text-sm">
                                    <p className="font-semibold">Response from {place.owner?.name || "the host"}</p>
                                    <p className="mt-1 text-slate-600">{booking.review.hostReply.text}</p>
                                </div>
                            )}
                        </div>
                    ) : (
                        <ReviewForm bookingId={booking._id} placeTitle={place.title} onDone={review => setBooking(b => ({ ...b, review }))} />
                    )}
                </div>
            )}

            {upcoming && (
                <div className="mt-8 border-t border-slate-200 pt-6">
                    <ErrorBox className="mb-4">{error}</ErrorBox>
                    {confirmCancel ? (
                        <div className="flex flex-wrap items-center gap-3">
                            <span className="text-sm text-slate-700">Cancel this booking?</span>
                            <button onClick={cancel} disabled={cancelling} className="btn bg-red-600 text-white hover:bg-red-700">
                                {cancelling ? <Spinner /> : "Yes, cancel"}
                            </button>
                            <button onClick={() => setConfirmCancel(false)} className="btn-secondary">Keep it</button>
                        </div>
                    ) : (
                        <button onClick={() => setConfirmCancel(true)} className="btn-secondary">Cancel booking</button>
                    )}
                </div>
            )}
        </div>
    );
}
