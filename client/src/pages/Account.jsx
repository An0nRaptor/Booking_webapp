import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { CalendarDays, User, LogOut, Heart, MessageSquare, LayoutDashboard, Building2, CalendarRange, ClipboardList } from "lucide-react";
import { useAuth } from "../auth.jsx";
import { useUnread } from "../inbox.jsx";
import { Avatar } from "../components/ui.jsx";

const GUEST_TABS = [
    { to: "/account", label: "Profile", icon: User, end: true },
    { to: "/account/trips", label: "Trips", icon: CalendarDays },
    { to: "/account/wishlists", label: "Wishlists", icon: Heart },
    { to: "/account/inbox", label: "Messages", icon: MessageSquare, badge: true }
];

const HOST_TABS = [
    { to: "/hosting", label: "Dashboard", icon: LayoutDashboard, end: true },
    { to: "/hosting/reservations", label: "Reservations", icon: ClipboardList },
    { to: "/hosting/calendar", label: "Calendar", icon: CalendarRange },
    { to: "/hosting/listings", label: "Listings", icon: Building2 },
    { to: "/account/inbox", label: "Messages", icon: MessageSquare, badge: true }
];

function TabNav({ tabs, label }) {
    const { unread } = useUnread();
    return (
        <nav className="mb-8 flex gap-2 overflow-x-auto pb-1" aria-label={label}>
            {tabs.map(({ to, label: text, icon: Icon, end, badge }) => (
                <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                        `flex flex-none items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                            isActive ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`
                    }
                >
                    <Icon className="h-4 w-4" /> {text}
                    {badge && unread > 0 && <span className="rounded-full bg-brand-500 px-1.5 text-xs text-white">{unread}</span>}
                </NavLink>
            ))}
        </nav>
    );
}

export function AccountLayout() {
    return (
        <div className="page py-8">
            <TabNav tabs={GUEST_TABS} label="Account" />
            <Outlet />
        </div>
    );
}

export function HostLayout() {
    return (
        <div className="page py-8">
            <TabNav tabs={HOST_TABS} label="Hosting" />
            <Outlet />
        </div>
    );
}

export function Profile() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    return (
        <div className="card mx-auto max-w-md p-8 text-center">
            <Avatar name={user.name} className="mx-auto h-20 w-20 text-3xl" />
            <h1 className="mt-4 text-2xl">{user.name}</h1>
            <p className="text-slate-500">{user.email}</p>
            {user.createdAt && <p className="mt-1 text-sm text-slate-500">Joined {new Date(user.createdAt).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</p>}
            {user.isDemo && (
                <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    This is a private demo account. It and everything you change are deleted after 24 hours.
                </p>
            )}
            <button onClick={() => { logout(); navigate("/"); }} className="btn-secondary mt-8">
                <LogOut className="h-4 w-4" /> Log out
            </button>
        </div>
    );
}
