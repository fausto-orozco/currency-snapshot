# Currency Snapshot

A simple, well-designed currency converter built for a web dev bootcamp
capstone. Convert between currencies with live rates, see a 30-day trend
chart for the pair, and get a one-line note on where today's rate sits
relative to its recent range.

Built with Express/Node.js on the server, calling the free
[Frankfurter API](https://frankfurter.dev) via Axios — no API key required.

## Features

- Convert any amount between currencies with dropdowns showing full currency
  names (and small flag icons)
- A 30-day trend chart for the selected pair (Chart.js)
- A contextual line comparing today's rate to its recent average, e.g.
  "USD/MXN is near the low end of its recent range"
- Graceful error handling for invalid pairs, invalid amounts, API
  timeouts/failures, and thin historical data
- Conversions are shareable via URL (`GET /convert?from=USD&to=MXN&amount=100`)
- Responsive layout — works on desktop and mobile

## Tech stack

- Node.js + Express
- EJS templates, vanilla CSS (no frontend framework, no build step)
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
├── index.js              # app entry point, static route + middleware
├── routes/
│   └── convert.js        # GET /convert — conversion, chart data, error handling
├── lib/
│   ├── fetchRates.js     # all Frankfurter API calls + currency list caching
│   └── flags.js          # currency code -> flag icon URL mapping
├── views/                # EJS templates
├── public/                # static CSS/JS
└── scripts/spike.js       # standalone script used to confirm the Frankfurter API's real response shapes
```

## Scope

This is a v1 capstone project. Out of scope by design: user accounts,
saved conversion history, and statistics beyond the single
average-comparison line. See `CLAUDE.md` for the full project brief.
