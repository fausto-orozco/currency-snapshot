const express = require("express");
const { getRate, getTimeSeries, getCurrencies } = require("../lib/fetchRates");
const { getFlagUrl } = require("../lib/flags");

const router = express.Router();

const CURRENCY_CODE_PATTERN = /^[A-Za-z]{3}$/;

// Compares today's rate to the average of the recent data points — that's
// the entire comparison the brief calls for ("nothing more complex than
// that"). Requires at least 10 points to avoid a misleading comparison
// based on too little history (the documented CLAUDE.md rule) — in
// practice, per the spike, this rarely triggers since Frankfurter
// backfills weekends, but a real holiday/outage could still thin out the
// data.
function buildContextLine(pair, rate, points) {
  if (!points || points.length < 10) {
    return null;
  }
  const rates = points.map((p) => p.rate);
  const average = rates.reduce((sum, r) => sum + r, 0) / rates.length;

  if (rate === average) {
    return null; // exactly at the average — no meaningful high/low to report
  }
  const direction = rate > average ? "high" : "low";
  return `${pair} is near the ${direction} end of its recent range.`;
}

// Percent change across the 30-day chart window (first point vs. last).
// Derived from the chartPoints we already fetched for the trend chart —
// no separate request needed for the header's "+2.14% (30D)" figure.
function buildPercentChange(points) {
  if (!points || points.length < 2) return null;
  const first = points[0].rate;
  const last = points[points.length - 1].rate;
  if (!first) return null;
  return ((last - first) / first) * 100;
}

// Turns a raw axios error into a message a user can actually act on,
// instead of a generic "something went wrong" for every failure mode.
function describeApiError(err) {
  if (err.isMalformed) {
    return "The exchange rate service returned an unexpected response. Please try again.";
  }
  if (err.response) {
    if (err.response.status === 429) {
      return "Too many requests to the exchange rate service. Please wait a moment and try again.";
    }
    // Frankfurter returns { status, message } for bad requests, e.g.
    // 422 "invalid currency: ZZZ" — confirmed by the spike.
    const apiMessage = err.response.data && err.response.data.message;
    if (err.response.status >= 400 && err.response.status < 500) {
      return apiMessage
        ? `Invalid currency pair: ${apiMessage}`
        : "That currency pair isn't valid. Please check your selection.";
    }
    return "The exchange rate service returned an unexpected response. Please try again.";
  }
  if (err.code === "ECONNABORTED") {
    return "The exchange rate service took too long to respond. Please try again.";
  }
  return "Could not reach the exchange rate service. Please try again shortly.";
}

function statusForError(err) {
  if (err.response) return err.response.status;
  if (err.code === "ECONNABORTED") return 504;
  return 502;
}

// Builds the dynamic hero heading, e.g.
// "25 USD to EUR - Convert US Dollars to Euros".
function buildHeading(amount, from, to, currencies) {
  const fromName = currencies[from] || from;
  const toName = currencies[to] || to;
  return `${amount} ${from} to ${to} - Convert ${fromName} to ${toName}`;
}

// Frankfurter's rate date is a calendar date (daily rates, no intraday
// updates), but the "as of" caption is meant to reflect when *we* fetched
// it — so we stamp it with the current server time rather than the bare
// date Frankfurter returns.
function formatTimestamp(date) {
  const formatted = date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
  return `${formatted} UTC`;
}

function wantsJsonResponse(req) {
  return req.query.format === "json" || (req.get("accept") || "").includes("application/json");
}

function sendSuccess(res, wantsJson, currencies, payload) {
  if (wantsJson) {
    return res.json({
      result: payload.converted,
      rate: payload.rate,
      timestamp: payload.timestamp,
      chartData: payload.chartPoints,
      contextLine: payload.contextLine,
      heading: payload.heading,
      percentChange: payload.percentChange,
    });
  }
  res.render("index", { currencies, getFlagUrl, error: null, ...payload });
}

// Soft failures (bad input, upstream API errors) render the same page the
// user was already on, with an inline message near the result — not the
// full error.ejs page, which is reserved for hard failures like the
// currency list itself failing to load.
function sendSoftError(res, wantsJson, status, message, currencies, { from, to, amount }) {
  if (wantsJson) {
    return res.status(status).json({ error: message });
  }
  res.status(status).render("index", {
    currencies,
    getFlagUrl,
    from,
    to,
    amount,
    rate: null,
    converted: null,
    timestamp: null,
    chartPoints: null,
    contextLine: null,
    percentChange: null,
    heading: "Currency Snapshot",
    error: message,
  });
}

router.get(["/", "/convert"], async (req, res) => {
  const wantsJson = wantsJsonResponse(req);

  // Currency list failing to load is a hard failure — without it we can't
  // even render the currency dropdowns, so there's no reasonable inline
  // state to fall back to.
  let currencies;
  try {
    currencies = await getCurrencies();
  } catch (err) {
    if (wantsJson) {
      return res.status(502).json({ error: "Could not load the currency list. Please try again." });
    }
    return res.status(502).render("error", {
      message: "Could not load the currency list. Please try again.",
    });
  }

  // Missing params (a bare "/" visit) default to a starting example rather
  // than an error — matches the reference site always showing a live rate.
  // Params that are *present but invalid* still get rejected below.
  const amountRaw = req.query.amount !== undefined ? req.query.amount : "1";
  const from = (req.query.from !== undefined ? req.query.from : "USD").toUpperCase();
  const to = (req.query.to !== undefined ? req.query.to : "EUR").toUpperCase();

  const parsedAmount = Number(amountRaw);
  const amountValid = amountRaw !== "" && !Number.isNaN(parsedAmount) && parsedAmount > 0;
  const fromValid = CURRENCY_CODE_PATTERN.test(from);
  const toValid = CURRENCY_CODE_PATTERN.test(to);

  if (!amountValid) {
    return sendSoftError(res, wantsJson, 400, "Please enter a positive number for the amount.", currencies, { from, to, amount: amountRaw });
  }
  if (!fromValid || !toValid) {
    return sendSoftError(res, wantsJson, 400, "Please select a valid currency for both fields.", currencies, { from, to, amount: amountRaw });
  }

  // Same-currency conversions are always 1:1 — skip the API call entirely
  // rather than asking Frankfurter to convert a currency to itself. There's
  // also no meaningful trend to chart for a pair that's always exactly 1,
  // so we skip the history fetch too.
  if (from === to) {
    return sendSuccess(res, wantsJson, currencies, {
      from,
      to,
      amount: parsedAmount,
      rate: 1,
      converted: parsedAmount.toFixed(2),
      timestamp: formatTimestamp(new Date()),
      chartPoints: null,
      contextLine: null,
      percentChange: null,
      heading: buildHeading(parsedAmount, from, to, currencies),
    });
  }

  try {
    const { rate } = await getRate(from, to);
    const converted = (parsedAmount * rate).toFixed(2);

    // Trend chart data is a nice-to-have on top of the core conversion —
    // if the history fetch fails, still show the conversion result rather
    // than failing the whole request over a chart.
    let chartPoints = null;
    try {
      chartPoints = await getTimeSeries(from, to);
    } catch (chartErr) {
      chartPoints = null;
    }

    const contextLine = buildContextLine(`${from}/${to}`, rate, chartPoints);

    return sendSuccess(res, wantsJson, currencies, {
      from,
      to,
      amount: parsedAmount,
      rate,
      converted,
      timestamp: formatTimestamp(new Date()),
      chartPoints,
      contextLine,
      percentChange: buildPercentChange(chartPoints),
      heading: buildHeading(parsedAmount, from, to, currencies),
    });
  } catch (err) {
    return sendSoftError(res, wantsJson, statusForError(err), describeApiError(err), currencies, { from, to, amount: amountRaw });
  }
});

module.exports = router;
