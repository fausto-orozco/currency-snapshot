const express = require("express");
const { getRate, getTimeSeries, getCurrencies } = require("../lib/fetchRates");
const { getFlagUrl } = require("../lib/flags");

const router = express.Router();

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

// Turns a raw axios error into a message a user can actually act on,
// instead of a generic "something went wrong" for every failure mode.
function describeApiError(err) {
  if (err.response) {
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

const CURRENCY_CODE_PATTERN = /^[A-Za-z]{3}$/;

router.get("/convert", async (req, res) => {
  const { from, to, amount } = req.query;

  const parsedAmount = Number(amount);
  if (!amount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
    return res.status(400).render("error", {
      message: "Please enter a positive number for the amount.",
    });
  }

  // Validate presence/format before the same-currency check below — without
  // this, two missing query params (from=undefined, to=undefined) would
  // both be `undefined` and incorrectly short-circuit into a "1:1" result.
  if (!CURRENCY_CODE_PATTERN.test(from) || !CURRENCY_CODE_PATTERN.test(to)) {
    return res.status(400).render("error", {
      message: "Please select a valid currency for both fields.",
    });
  }

  // Same-currency conversions are always 1:1 — skip the API call entirely
  // rather than asking Frankfurter to convert a currency to itself. There's
  // also no meaningful trend to chart for a pair that's always exactly 1,
  // so we skip the history fetch too.
  // The result page re-renders the same form (prefilled with this
  // submission) above the result, so it needs the currency list too.
  let currencies;
  try {
    currencies = await getCurrencies();
  } catch (err) {
    return res.status(502).render("error", {
      message: "Could not load the currency list. Please try again.",
    });
  }

  if (from.toUpperCase() === to.toUpperCase()) {
    return res.render("result", {
      from,
      to,
      amount: parsedAmount,
      rate: 1,
      converted: parsedAmount.toFixed(2),
      chartPoints: null,
      contextLine: null,
      currencies,
      getFlagUrl,
    });
  }

  try {
    const rate = await getRate(from, to);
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

    res.render("result", {
      from, to, amount: parsedAmount, rate, converted, chartPoints, contextLine, currencies, getFlagUrl,
    });
  } catch (err) {
    const status = err.response ? err.response.status : 502;
    res.status(status >= 400 && status < 600 ? status : 502).render("error", {
      message: describeApiError(err),
    });
  }
});

module.exports = router;
