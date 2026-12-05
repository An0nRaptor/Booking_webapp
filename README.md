# TravelNest

An Airbnb-style booking platform. Guests search stays on a map, book with live nightly pricing, review their trips and message hosts. Hosts run their listings from a dashboard with earnings charts, a pricing calendar and a reservations list.

**Live demo:** https://mern-booking-webapp.netlify.app. Press **Try the demo** on the login page to get a private sandbox account with past and upcoming trips, two listings of your own, guest bookings, reviews and unread messages. It is deleted after 24 hours.

## Features

**Search & discovery**
- Split list + map view (Leaflet / OpenStreetMap) with price pins that cluster when they overlap; hovering a card highlights its pin
- "Search as I move the map": results limited to the visible area (MongoDB `2dsphere` geo query)
- Filters: dates (availability), guests, price range with a histogram, amenities, category; sort by price, rating or newest; pagination
- With dates, every card shows the real total for the stay

**Booking**
- Two-month availability calendar with per-night prices; booked and host-blocked nights are crossed out
- Weekend rates, per-date price overrides and a cleaning fee, all priced on the server (the browser's price is never trusted)
- Double-booking protection, capacity and date validation

**Reviews & ratings**
- Guests review completed stays only, once per booking, on five aspects (cleanliness, accuracy, communication, location, value)
- Aspect averages, a Bayesian "recommended" score for ranking (new listings aren't pushed down or up by one review), host replies

**Wishlists & messaging**
- Heart any stay into one or more named wishlists
- A message thread per booking between guest and host, with read receipts and an unread badge (polled only while the tab is visible)

**Hosting**
- Dashboard: earned vs upcoming revenue by month (SVG chart with tooltip and table view), 30-day occupancy per listing, upcoming check-ins, reviews to reply to
- Calendar: select a range of nights to block, open, or set a custom price; booked nights are protected
- Reservations (upcoming / current / past) and listing management with a map location picker and browser-side photo compression

**Performance**
- Every route is its own lazily loaded chunk; the map library only loads on pages with a map (initial JS ≈ 72 kB gzipped)
- Photos stored in GridFS with a separate small thumbnail for cards; both served with immutable CDN caching
- Self-hosted variable font, prioritised hero image, lazy map below the fold

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 18, React Router, Tailwind CSS, Vite, Leaflet, lucide-react |
| Backend | Node.js, Express, Mongoose, JWT, bcrypt, Multer |
| Database | MongoDB Atlas (geo indexes, aggregation pipelines); photos in **GridFS** |
| Hosting | One Netlify site: static frontend + the Express API as a Netlify Function at `/api/*` |

## Project structure

```
client/src/pages/          Home, Search, PlacePage, Bookings, Wishlists, Inbox, Account
client/src/pages/host/     Dashboard, HostCalendar, Reservations, Listings
client/src/components/     SearchMap, DateRangePicker, BookingWidget, Reviews, ...
server/app.js              Express app; mounts the routers in server/routes/
server/models/             User, Place, Booking, Review, Wishlist, Message
server/pricing.js          Nightly rates, weekend pricing and quotes
server/ratings.js          Rating aggregation + Bayesian score
server/demo.js             Builds and cleans up private demo accounts
server/seed.js             Demo listings, guests, bookings and reviews
netlify/functions/         Wraps the Express app as a serverless function
```

## Running locally

```bash
npm install                 # server deps
npm --prefix client install # client deps
cp .env.example .env        # then fill in MONGO_URL and JWT_SECRET
npm run seed                # demo listings, guests, bookings and reviews
npm run dev:server          # API on http://localhost:4000
npm run dev:client          # app on http://localhost:5173 (proxies /api)
```

## API

| Method | Path | Auth | |
|---|---|---|---|
| POST | `/api/register`, `/api/login`, `/api/demo` | | Returns `{ token, user }`; `demo` builds a private sandbox (rate-limited) |
| GET | `/api/profile` | ✓ | Current user |
| GET | `/api/places` | | Search: `q, guests, checkIn, checkOut, minPrice, maxPrice, perks, category, bbox, sort, page` |
| GET | `/api/places/facets` | | Price histogram and category counts |
| GET | `/api/places/:id`, `/api/places/:id/availability` | | Listing; booked/blocked nights and prices |
| GET | `/api/places/:id/reviews` | | Paged reviews |
| GET / PUT | `/api/places/:id/calendar` | ✓ host | Calendar; block/open nights, set prices |
| GET | `/api/user-places` | ✓ | Your listings |
| POST / PUT / DELETE | `/api/places`, `/api/places/:id` | ✓ | Create / update / delete (owner only) |
| POST | `/api/upload`, `/api/upload-by-link` | ✓ | Store photos (+ thumbnails) in GridFS |
| GET | `/api/photos/:id`, `/api/photos/:id/thumb` | | Serve a photo (cached immutably) |
| GET / POST | `/api/bookings` | ✓ | Your trips / book a stay |
| GET / DELETE | `/api/bookings/:id` | ✓ | Trip details / cancel an upcoming trip |
| POST | `/api/bookings/:id/review` | ✓ | Review a completed stay |
| PUT / DELETE | `/api/reviews/:id/reply`, `/api/reviews/:id` | ✓ | Host reply / delete own review |
| GET / POST | `/api/bookings/:id/messages` | ✓ | Thread for a booking (reading marks it read) |
| GET | `/api/inbox`, `/api/inbox/unread` | ✓ | Conversations, unread count |
| GET / POST / PATCH / DELETE | `/api/wishlists`, `/api/wishlists/:id` | ✓ | Wishlists |
| PUT / DELETE | `/api/wishlists/:id/places/:placeId` | ✓ | Add / remove a stay |
| GET | `/api/host/overview`, `/api/host/reservations?when=` | ✓ | Dashboard data, reservations |

Demo listing photos are public-domain / CC0 images from [Wikimedia Commons](https://commons.wikimedia.org).
