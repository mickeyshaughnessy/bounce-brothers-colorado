# Bounce Brothers Colorado

Static website for a one-unit crocodile bounce house rental serving Lakewood, Arvada, Wheat Ridge, and most of Denver.

This folder is meant to live at ~/Repos/bounce-brothers-colorado.

## Run locally

Needs Node.js 18 or newer (built-in fetch). No extra packages.

From this folder, start server.mjs using the package.json start script. Then open port 3000 on localhost.

The start script is: node server.mjs

PORT defaults to 3000.

## Booking API

The request form always shows a success state after a valid submit. When the local app is running, it also POSTs JSON to /api/book, which appends the request to data/bookings.json (the data folder is created if needed).

### Environment variables

Reads process.env directly. Do not commit secrets.

- PORT: listen port (default 3000)
- RESERVATION_WEBHOOK_URL: if set, each booking is also POSTed as JSON to this URL. If the webhook fails, the booking is still saved and the API still returns 200.
- ADMIN_KEY: if set, GET /admin/bookings?key=ADMIN_KEY lists saved bookings. If unset, that route 404s. Wrong key returns 401.

Set ADMIN_KEY and optionally RESERVATION_WEBHOOK_URL in the environment before starting. Then open /admin/bookings?key=YOUR_KEY

data/bookings.json is gitignored.

## Deploy

The pages (index.html, book.html, terms.html, css/, js/, images/) are static and can go to Netlify, Vercel, GitHub Pages, or any host. A netlify.toml is included so Netlify publishes this folder.

Booking save and webhook logic lives in server.mjs. A static host will still show the form success message, but requests will not persist unless you run that Node process (Fly, Render, a VPS, and similar).

Open Graph image URLs are site-root relative (/images/...). After you have a custom domain, crawlers resolve them against that domain.

## What the owner still needs to provide

This site is ready to show the offer and collect date requests. It is not a finished business listing until you add:

- Photos of YOUR crocodile: replace images/crocodile-bounce-house.png with pictures of the actual unit you own and set up. Keep the filename or update the HTML.
- A phone number: there is none on the site on purpose. Add it when you want people to call.
- A custom domain: point it at the static host (and the booking process, if you run one). Update canonical / Open Graph URLs if you want them absolute.

Do not invent extra inventory, hourly rates, reviews, or park promises. The live offer is one crocodile bounce house, $125 per full day, backyards first.

## Pages

- /  offer, service area, how it works, FAQ
- /book.html  request form
- /terms.html  rental terms in plain language (not legal advice)
