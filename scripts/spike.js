// Spike script — NOT part of the app. Purpose: confirm the real response
// shape of the three Frankfurter endpoints we depend on before building
// any app code around assumptions. Run with: node scripts/spike.js
const axios = require("axios");

const BASE_URL = "https://api.frankfurter.dev/v2";

// Helper to format a Date as YYYY-MM-DD, which is what Frankfurter expects.
function toISODate(date) {
  return date.toISOString().slice(0, 10);
}

async function run() {
  // --- 1. Single-pair current rate ---
  console.log("\n=== GET /v2/rate/USD/MXN ===");
  try {
    const res = await axios.get(`${BASE_URL}/rate/USD/MXN`);
    console.log("status:", res.status);
    console.log(JSON.stringify(res.data, null, 2));
    console.log("typeof res.data.rate:", typeof res.data.rate);
  } catch (err) {
    console.log("ERROR:", err.response ? err.response.status : err.message, err.response && err.response.data);
  }

  // --- 2. Time series over the last 30 days, base explicit ---
  // Pick a 30-day window that we know spans at least one weekend, so we can
  // see what a gap actually looks like in the real payload.
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - 30);
  const fromDate = toISODate(start);

  console.log(`\n=== GET /v2/rates?from=${fromDate}&quotes=MXN&base=USD ===`);
  try {
    const res = await axios.get(`${BASE_URL}/rates`, {
      params: { from: fromDate, quotes: "MXN", base: "USD" },
    });
    console.log("status:", res.status);
    console.log(JSON.stringify(res.data, null, 2));

    // IMPORTANT DISCOVERY: the real /v2/rates response is an ARRAY of
    // {date, base, quote, rate} objects, not an object keyed by date with
    // a "rates" map. Adjusting the gap-check to match reality.
    const points = Array.isArray(res.data) ? res.data : [];
    const dateSet = new Set(points.map((p) => p.date));
    console.log(`\nNumber of data points returned: ${points.length}`);
    console.log("First date:", points[0] && points[0].date, " Last date:", points[points.length - 1] && points[points.length - 1].date);

    console.log("\nGap check (calendar day -> present in response? / rate):");
    const cursor = new Date(start);
    const end = new Date(today);
    while (cursor <= end) {
      const iso = toISODate(cursor);
      const dayName = cursor.toLocaleDateString("en-US", { weekday: "short" });
      const point = points.find((p) => p.date === iso);
      if (!point) {
        console.log(`  ${iso} (${dayName}) -> MISSING`);
      } else if (dayName === "Sat" || dayName === "Sun") {
        console.log(`  ${iso} (${dayName}) -> present, rate=${point.rate}  <-- weekend`);
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  } catch (err) {
    console.log("ERROR:", err.response ? err.response.status : err.message, err.response && err.response.data);
  }

  // --- 3. Full currency list (for dropdown labels) ---
  console.log("\n=== GET /v2/currencies ===");
  try {
    const res = await axios.get(`${BASE_URL}/currencies`);
    console.log("status:", res.status);
    const entries = Object.entries(res.data);
    console.log(`Number of currencies: ${entries.length}`);
    console.log("Sample entries:", JSON.stringify(Object.fromEntries(entries.slice(0, 5)), null, 2));
  } catch (err) {
    console.log("ERROR:", err.response ? err.response.status : err.message, err.response && err.response.data);
  }

  // --- 4. Error shape check: invalid currency code ---
  console.log("\n=== GET /v2/rate/USD/ZZZ (invalid quote, to see error shape) ===");
  try {
    const res = await axios.get(`${BASE_URL}/rate/USD/ZZZ`);
    console.log("status:", res.status);
    console.log(JSON.stringify(res.data, null, 2));
  } catch (err) {
    console.log("status:", err.response ? err.response.status : "no response");
    console.log("body:", JSON.stringify(err.response && err.response.data, null, 2));
  }
}

run();
