const axios = require("axios");

const BASE_URL = "https://api.frankfurter.dev/v2";

// Without an explicit timeout, axios will hang indefinitely if Frankfurter
// stalls — that would leave the user staring at a spinner forever instead
// of seeing a graceful error.
const REQUEST_TIMEOUT_MS = 8000;

// Fetches a single current conversion rate between two currencies.
// Returns { rate, date } — date is Frankfurter's own "as of" date for the
// rate, needed for the freshness caption and JSON payload timestamp.
async function getRate(from, to) {
  const res = await axios.get(`${BASE_URL}/rate/${from}/${to}`, {
    timeout: REQUEST_TIMEOUT_MS,
  });
  // Guard against a malformed/empty body slipping through as a "success" —
  // a non-numeric rate would otherwise silently become NaN downstream.
  // Flagged with `isMalformed` so callers can give a more accurate error
  // message than the generic "could not reach the service" one.
  if (typeof res.data.rate !== "number" || Number.isNaN(res.data.rate)) {
    const err = new Error("Malformed rate response from Frankfurter");
    err.isMalformed = true;
    throw err;
  }
  return { rate: res.data.rate, date: res.data.date };
}

// The currency list barely ever changes, so we fetch it once per server
// process and reuse it for every request instead of hitting the API again.
let currenciesCache = null;

async function getCurrencies() {
  if (currenciesCache) {
    return currenciesCache;
  }
  const res = await axios.get(`${BASE_URL}/currencies`, {
    timeout: REQUEST_TIMEOUT_MS,
  });
  if (!Array.isArray(res.data)) {
    throw new Error("Malformed currencies response from Frankfurter");
  }
  // Response is an array of {iso_code, name, ...}; reshape into a simple
  // { CODE: "Full Name" } map, which is what the dropdown views need.
  currenciesCache = Object.fromEntries(
    res.data.map((entry) => [entry.iso_code, entry.name])
  );
  return currenciesCache;
}

// Fetches however many daily data points Frankfurter returns for the last
// 30 calendar days. Confirmed by spike (scripts/spike.js): the response is
// a flat array of {date, base, quote, rate} objects, and in practice every
// calendar day comes back (weekends included, carrying the last trading
// day's rate) — but we still don't assume a fixed count, since a real
// holiday/outage could produce fewer points.
async function getTimeSeries(base, quote) {
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - 30);
  const fromDate = start.toISOString().slice(0, 10);

  const res = await axios.get(`${BASE_URL}/rates`, {
    params: { from: fromDate, quotes: quote, base },
    timeout: REQUEST_TIMEOUT_MS,
  });
  if (!Array.isArray(res.data)) {
    const err = new Error("Malformed time series response from Frankfurter");
    err.isMalformed = true;
    throw err;
  }
  return res.data; // array of { date, base, quote, rate }, ascending by date
}

module.exports = { getRate, getCurrencies, getTimeSeries };
