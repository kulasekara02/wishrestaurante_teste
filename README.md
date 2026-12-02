# Wish Restaurante & Sushi — customer booking website

A lightweight, database-backed customer website and reservation system. It uses Node.js built-ins and SQLite, so no third-party packages are needed. Node.js 22.5 or later is required for `node:sqlite`.

## Run locally

```sh
npm start
```

Visit `http://localhost:3000`. Data is stored in `.data/wish.sqlite` by default; set `DATA_DIRECTORY` to use another persistent directory. `npm run dev` restarts the server when source files change. Run the tests with `npm test`.

## GitHub Pages preview

After a repository admin selects **Settings → Pages → Build and deployment → Source: GitHub Actions**, pushing changes to `public/` on `main` deploys a static visual preview to GitHub Pages. This one-time setting is needed because the current GitHub App session cannot create the Pages site. GitHub Pages cannot run the Node.js/SQLite application: reservation availability, submissions, the admin panel, and shared food ordering are intentionally disabled on the Pages preview. Use the Node.js application for those features; do not treat the Pages preview as a live booking service.

Set a long, unique `ADMIN_PASSWORD` before exposing `/admin`. The admin interface supports reservations and status updates, table setup, capacity and opening-hour settings, and menu editing. No example floor plan is seeded: add the restaurant's actual tables before assigning or confirming seating. Table combinations require a shared join group and the joinable setting on each participating table.

## Optional email delivery

Configure `RESEND_API_KEY`, `EMAIL_FROM`, and `RESTAURANT_NOTIFY_EMAIL` to deliver reservation request/status and submitted group-order emails. Without these values, requests are saved normally and notification delivery is marked `not_configured` in the admin panel; customers are never told an email was sent. Email delivery uses Resend's HTTP API. Set `SECURE_COOKIES=true` when HTTPS terminates at a reverse proxy.

## Booking behavior

- Reservations are stored as **pending confirmation**. Customers are not shown a confirmation until a manager explicitly confirms them.
- Arrival times are generated from the saved daily opening windows and booking duration. Capacity counts active requests as well as confirmed bookings; table arrangements are checked for overlapping booking and preparation intervals.
- A request can still be submitted when the real table layout has no suitable automatic arrangement. It remains pending for the restaurant to review and assign seating.
- Organisers can share a capability link for food selections. Guests submit once per email, the restaurant-configured deadline limits guest submissions, and the organiser or manager must close the order before the restaurant is notified of the final group pre-order.
- Menu categories are initialized, but dishes, prices, ingredients, allergens, and photos are intentionally not invented. Add only restaurant-approved information in the admin menu editor.
- Menu prices are stored in cents and pre-orders use the database price, not a price supplied by the browser.
- Reservations are accepted without a customer account. Reservation changes and cancellations are manager-managed; group-order management is available only through the organiser's capability link.

## Before production

The official website and menu PDF URLs could not be reached from the build environment. The homepage therefore does not present unverified photos or menu items as Wish assets. The menu editor accepts HTTPS image URLs for approved dishes, but does not yet support image uploads or gallery reordering; the homepage gallery remains an explicitly labelled placeholder.

Before launch, use HTTPS, set a strong admin password and email credentials, back up the persistent SQLite data directory, populate and verify the actual table layout and approved menu, and have the restaurant review the booking policy, GDPR/privacy notice, and email copy. The initial customer form accepts reservation requests; table confirmation and complex group arrangements require manager review. Customer accounts, self-service reservation changes/cancellations, direct image uploads, gallery management, and production deployment are not implemented in this initial version. Shared guest orders collect an email address to prevent duplicate submissions; make sure the restaurant's retention and privacy policy covers it. Obtain restaurant-owner approval before configuring business accounts, importing private assets, or deploying the site.
