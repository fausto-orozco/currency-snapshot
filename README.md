# Currency Snapshot

A currency converter built for a web dev bootcamp capstone, styled after
xe.com's converter. Convert between currencies with live rates that update
as you type, browse a searchable currency picker with real flag icons, see
a 30-day trend chart for the pair, and get a one-line note on where today's
rate sits relative to its recent range.

Built with Express/Node.js on the server, calling the free
[Frankfurter API](https://frankfurter.dev) via Axios — no API key required.

## Features

- Reactive conversion — typing an amount or picking a currency updates the
  result, rate, chart, and heading in place, no button click or page reload
- Custom searchable currency dropdown: search matches both code and name
  (e.g. "peso" surfaces every peso currency), Popular/All sections, real
  flag images (no emoji), full keyboard support
- A 30-day trend chart (Chart.js) with a live-updating header: current rate,
  freshness timestamp with a pulsing status dot, and the pair's percent
  change over the window (colored green/red)
- A contextual line comparing today's rate to its recent average, e.g.
  "USD/MXN is near the low end of its recent range"
- Graceful, inline error handling for invalid pairs, invalid amounts, API
  timeouts/failures, rate limiting, and thin historical data
- Conversions are shareable via URL (`GET /convert?from=USD&to=MXN&amount=100`)
  and that URL renders a full, pre-filled page with no JS required
- Responsive layout — works on desktop and mobile

## Tech stack

- Node.js + Express
- EJS templates, vanilla CSS (no frontend framework, no build step)
- Plus Jakarta Sans (Google Fonts CDN)
- Axios for server-side API calls
- Chart.js via CDN for the trend chart

## Setup

Requires [Node.js](https://nodejs.org/) (v18 or later recommended).

```bash
git clone <this-repo-url>
cd currency-snapshot
npm install
npm run dev
```

The app will be running at [http://localhost:3000](http://localhost:3000).

- `npm run dev` — starts the server with nodemon (auto-restarts on file changes)
- `npm start` — starts the server normally (used in production)

No environment variables or API keys are needed — the Frankfurter API is
free and open. The only environment variable the app reads is `PORT`
(defaults to `3000` locally; hosting platforms like Render/Railway set
this automatically).

## Deploying

The server already reads its port from `process.env.PORT`, so it works
as-is on Render, Railway, or any similar Node hosting platform:

1. Push this repo to GitHub.
2. Create a new Web Service on Render (or Railway) and point it at the repo.
3. Build command: `npm install`
4. Start command: `npm start`
5. No environment variables need to be configured.

## Project structure

```
currency-snapshot/
├── index.js              # app entry point, static middleware, mounts the router
├── routes/
│   └── convert.js        # GET /, /convert — conversion, chart data, dual HTML/JSON response, error handling
├── lib/
│   ├── fetchRates.js     # all Frankfurter API calls + currency list caching
│   └── flags.js          # currency code -> flag icon URL mapping
├── views/                # EJS templates
├── public/
│   ├── style.css
│   ├── script.js         # reactive conversion: debounced fetch, DOM updates, chart, URL sync
│   └── dropdown.js       # searchable currency dropdown component
└── scripts/spike.js       # standalone script used to confirm the Frankfurter API's real response shapes
```

## Scope

This is a bootcamp capstone project. Out of scope by design: user accounts,
saved conversion history, and statistics beyond the single
average-comparison line and 30-day percent change.
