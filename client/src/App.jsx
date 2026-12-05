import { lazy, Suspense, useEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import Header, { Logo } from "./components/Header.jsx";
import { EmptyState, PageLoader, RequireAuth } from "./components/ui.jsx";
import Home from "./pages/Home.jsx";

// Every other page is its own chunk, so the first visit only downloads the
// home page (and the map library only loads where a map is shown).
const Search = lazy(() => import("./pages/Search.jsx"));
const PlacePage = lazy(() => import("./pages/PlacePage.jsx"));
const AuthPage = lazy(() => import("./pages/AuthPage.jsx"));
const account = () => import("./pages/Account.jsx");
const AccountLayout = lazy(() => account().then(m => ({ default: m.AccountLayout })));
const HostLayout = lazy(() => account().then(m => ({ default: m.HostLayout })));
const Profile = lazy(() => account().then(m => ({ default: m.Profile })));
const bookings = () => import("./pages/Bookings.jsx");
const MyBookings = lazy(() => bookings().then(m => ({ default: m.MyBookings })));
const BookingDetail = lazy(() => bookings().then(m => ({ default: m.BookingDetail })));
const wishlists = () => import("./pages/Wishlists.jsx");
const WishlistIndex = lazy(() => wishlists().then(m => ({ default: m.WishlistIndex })));
const WishlistDetail = lazy(() => wishlists().then(m => ({ default: m.WishlistDetail })));
const Inbox = lazy(() => import("./pages/Inbox.jsx"));
const Dashboard = lazy(() => import("./pages/host/Dashboard.jsx"));
const Reservations = lazy(() => import("./pages/host/Reservations.jsx"));
const calendar = () => import("./pages/host/HostCalendar.jsx");
const HostCalendar = lazy(calendar);
const CalendarIndex = lazy(() => calendar().then(m => ({ default: m.CalendarIndex })));
const listings = () => import("./pages/host/Listings.jsx");
const MyPlaces = lazy(() => listings().then(m => ({ default: m.MyPlaces })));
const PlaceForm = lazy(() => listings().then(m => ({ default: m.PlaceForm })));

function ScrollToTop() {
    const { pathname } = useLocation();
    // Braces matter: newer browsers return a Promise from scrollTo, which
    // React would otherwise treat as a cleanup function and crash on.
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);
    return null;
}

// Old links (before the hosting area existed) keep working.
function Redirect({ to }) {
    const { id } = useParams();
    return <Navigate to={to.replace(":id", id || "")} replace />;
}

function Footer() {
    return (
        <footer className="mt-16 border-t border-slate-200 bg-slate-50">
            <div className="page flex flex-col items-center justify-between gap-4 py-8 text-sm text-slate-500 sm:flex-row">
                <Logo />
                <p>
                    A portfolio project by{" "}
                    <a href="https://my-portfoliosite07.netlify.app" className="font-semibold text-slate-700 underline">Rahul Yadav</a>
                    {" · "}
                    <a href="https://github.com/An0nRaptor/Booking_webapp" className="underline">Source on GitHub</a>
                </p>
            </div>
        </footer>
    );
}

export default function App() {
    const { pathname } = useLocation();
    // The search page is a full-height map view; it has no footer.
    const bare = pathname === "/search";
    return (
        <div className="flex min-h-screen flex-col">
            <ScrollToTop />
            <Header />
            <main className="flex-1">
                <Suspense fallback={<PageLoader />}>
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/search" element={<Search />} />
                        <Route path="/place/:id" element={<PlaceDetailsKeyed />} />
                        <Route path="/login" element={<AuthPage mode="login" />} />
                        <Route path="/register" element={<AuthPage mode="register" />} />
                        <Route path="/account" element={<RequireAuth><AccountLayout /></RequireAuth>}>
                            <Route index element={<Profile />} />
                            <Route path="trips" element={<MyBookings />} />
                            <Route path="trips/:id" element={<BookingDetail />} />
                            <Route path="wishlists" element={<WishlistIndex />} />
                            <Route path="wishlists/:id" element={<WishlistDetail />} />
                            <Route path="inbox" element={<Inbox />} />
                            <Route path="inbox/:bookingId" element={<Inbox />} />
                            <Route path="bookings" element={<Navigate to="/account/trips" replace />} />
                            <Route path="bookings/:id" element={<Redirect to="/account/trips/:id" />} />
                            <Route path="places" element={<Navigate to="/hosting/listings" replace />} />
                            <Route path="places/new" element={<Navigate to="/hosting/listings/new" replace />} />
                            <Route path="places/:id" element={<Redirect to="/hosting/listings/:id" />} />
                        </Route>
                        <Route path="/hosting" element={<RequireAuth><HostLayout /></RequireAuth>}>
                            <Route index element={<Dashboard />} />
                            <Route path="reservations" element={<Reservations />} />
                            <Route path="calendar" element={<CalendarIndex />} />
                            <Route path="calendar/:id" element={<HostCalendar />} />
                            <Route path="listings" element={<MyPlaces />} />
                            <Route path="listings/new" element={<PlaceForm key="new" />} />
                            <Route path="listings/:id" element={<PlaceForm key="edit" />} />
                        </Route>
                        <Route
                            path="*"
                            element={
                                <div className="page py-16">
                                    <EmptyState title="Page not found" action={<Link to="/" className="btn-primary">Go home</Link>}>
                                        The page you’re looking for doesn’t exist.
                                    </EmptyState>
                                </div>
                            }
                        />
                    </Routes>
                </Suspense>
            </main>
            {!bare && <Footer />}
        </div>
    );
}

// A new listing id remounts the page, so no state leaks between listings.
function PlaceDetailsKeyed() {
    const { id } = useParams();
    return <PlacePage key={id} />;
}
