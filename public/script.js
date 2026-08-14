const amountInput = document.getElementById("amount");
// The dropdown component (dropdown.js) owns its own DOM/rendering; these
// hidden inputs are just the plain value source it updates, same contract
// a native <select> used to provide.
const fromSelect = document.getElementById("from");
const toSelect = document.getElementById("to");
const resultAmountEl = document.getElementById("result-amount");
const rateInfo = document.getElementById("rate-info");
const contextLineEl = document.getElementById("context-line");
const heroHeading = document.getElementById("hero-heading");
const chartWrap = document.getElementById("chart-wrap");
const chartCurrentRateEl = document.getElementById("chart-current-rate");
const chartTimestampEl = document.getElementById("chart-timestamp");
const chartPairLabelEl = document.getElementById("chart-pair-label");
const chartChangeEl = document.getElementById("chart-change");

// Guard for pages (e.g. error.ejs) that don't render the dropdown markup
// and therefore never load dropdown.js.
const fromDropdown = typeof initCurrencyDropdown === "function" ? initCurrencyDropdown("from") : null;
const toDropdown = typeof initCurrencyDropdown === "function" ? initCurrencyDropdown("to") : null;

if (fromSelect) fromSelect.addEventListener("change", () => scheduleUpdate(true));
if (toSelect) toSelect.addEventListener("change", () => scheduleUpdate(true));

// Swap the "from" and "to" selections, then trigger a single immediate
// update — a swap is a deliberate action, not something to debounce.
const swapBtn = document.getElementById("swap-btn");
if (swapBtn && fromDropdown && toDropdown) {
  swapBtn.addEventListener("click", () => {
    const oldFrom = fromDropdown.getValue();
    const oldTo = toDropdown.getValue();
    fromDropdown.setValue(oldTo);
    toDropdown.setValue(oldFrom);
    scheduleUpdate(true);
  });
}

// ---- Reactive conversion ----
// One shared Chart.js instance, reused (rather than destroyed/recreated)
// across updates so the chart doesn't flicker on every keystroke.
let chartInstance = null;

function renderChart(points) {
  if (!chartWrap) return;
  if (!points || points.length === 0) {
    chartWrap.style.display = "none";
    if (chartInstance) {
      chartInstance.destroy();
      chartInstance = null;
    }
    return;
  }
  chartWrap.style.display = "";
  const labels = points.map((p) => p.date);
  const data = points.map((p) => p.rate);

  if (chartInstance) {
    chartInstance.data.labels = labels;
    chartInstance.data.datasets[0].data = data;
    chartInstance.update();
    return;
  }

  const canvas = document.getElementById("trendChart");
  if (!canvas || typeof Chart === "undefined") return;
  chartInstance = new Chart(canvas, {
    type: "line",
    data: {
      labels,
      datasets: [{
        data,
        borderColor: "#006ce0",
        // Scriptable function (recomputed on each render/resize) rather
        // than a fixed gradient object, so the fill still looks right
        // after a viewport resize changes the chart's pixel height.
        backgroundColor: (context) => {
          const { ctx, chartArea } = context.chart;
          if (!chartArea) return null;
          const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
          gradient.addColorStop(0, "#d0e4ff");
          gradient.addColorStop(1, "rgba(208, 228, 255, 0)");
          return gradient;
        },
        fill: true,
        tension: 0.3,
        pointRadius: 0,
        borderWidth: 2,
      }],
    },
    options: {
      plugins: { legend: { display: false } },
      // Right-side padding keeps the line from ever touching the axis
      // label column — the reference chart's line runs right up against
      // its labels at the right edge, which we're deliberately not
      // replicating.
      layout: { padding: { top: 4, right: 6, bottom: 0, left: 0 } },
      scales: {
        x: { display: false },
        y: {
          position: "right",
          grid: { color: "rgba(255, 255, 255, 0.08)" },
          ticks: { color: "rgba(255, 255, 255, 0.55)", font: { size: 10 }, maxTicksLimit: 5, padding: 8 },
        },
      },
    },
  });
}

function renderChartHeader(from, to, rate, timestamp, percentChange) {
  if (chartCurrentRateEl) chartCurrentRateEl.textContent = `1 ${from} = ${rate} ${to}`;
  if (chartTimestampEl) chartTimestampEl.textContent = timestamp;
  if (chartPairLabelEl) chartPairLabelEl.textContent = `${from} to ${to} Chart`;
  if (chartChangeEl) {
    if (percentChange === null || percentChange === undefined) {
      chartChangeEl.textContent = "";
    } else {
      const sign = percentChange >= 0 ? "+" : "";
      chartChangeEl.textContent = `${sign}${percentChange.toFixed(2)}% (30D)`;
      chartChangeEl.classList.toggle("negative", percentChange < 0);
      chartChangeEl.classList.toggle("positive", percentChange >= 0);
    }
  }
}

// Render the chart from the data the server already embedded in the page,
// instead of firing a redundant fetch immediately after page load.
if (typeof window !== "undefined" && window.__initialChartPoints) {
  renderChart(window.__initialChartPoints);
}

function currentParams() {
  return {
    amount: amountInput ? amountInput.value : "1",
    from: fromSelect ? fromSelect.value : "USD",
    to: toSelect ? toSelect.value : "EUR",
  };
}

// Catches obviously-bad input before hitting the network, so a stray
// keystroke doesn't round-trip to the server just to be told it's invalid.
function clientAmountError(amount) {
  const parsed = Number(amount);
  if (amount === "" || Number.isNaN(parsed) || parsed <= 0) {
    return "Please enter a positive number for the amount.";
  }
  return null;
}

function renderResult(data, to, from) {
  if (resultAmountEl) {
    const [intPart, decPart] = String(data.result).split(".");
    resultAmountEl.innerHTML = `<span class="result-integer">${intPart}</span><span class="result-decimals">.${decPart || "00"}</span>`;
    // Brief fade so the updated figure doesn't just snap to the new value.
    resultAmountEl.classList.remove("fade-update");
    void resultAmountEl.offsetWidth;
    resultAmountEl.classList.add("fade-update");
  }
  if (rateInfo) {
    rateInfo.dataset.error = "false";
    rateInfo.innerHTML = `
      <p class="rate-line" id="rate-line">1.00 ${from} = ${data.rate} ${to}</p>
      <p class="freshness-caption" id="freshness-caption">Rate as of ${data.timestamp}</p>
      <p class="disclaimer">Rates provided by Frankfurter (European Central Bank reference rates). For informational purposes only.</p>
    `;
  }
  if (contextLineEl) {
    contextLineEl.textContent = data.contextLine || "";
    contextLineEl.style.display = data.contextLine ? "" : "none";
  }
}

function renderError(message) {
  if (resultAmountEl) resultAmountEl.textContent = "—";
  if (rateInfo) {
    rateInfo.dataset.error = "true";
    rateInfo.innerHTML = `<p class="inline-error" id="inline-error" role="alert">${message}</p>`;
  }
  if (contextLineEl) {
    contextLineEl.textContent = "";
    contextLineEl.style.display = "none";
  }
  // Covers both server-side errors and the client-only validation
  // short-circuit below — neither should leave a stale chart on screen.
  renderChart(null);
}

let debounceTimer = null;
function scheduleUpdate(immediate) {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  // Currency changes fire right away; typing an amount debounces ~300ms so
  // we're not hammering the API on every keystroke.
  if (immediate) {
    fetchAndUpdate();
  } else {
    debounceTimer = setTimeout(fetchAndUpdate, 300);
  }
}

// Guards against out-of-order responses: a currency change can trigger a
// slow request (rate + 30-day history) that's still in flight when a
// later, faster interaction (e.g. a client-only validation error) has
// already updated the DOM. Without this, the stale response would land
// last and silently clobber the newer state.
let requestSeq = 0;

async function fetchAndUpdate() {
  const seq = ++requestSeq;
  const { amount, from, to } = currentParams();

  const clientError = clientAmountError(amount);
  if (clientError) {
    renderError(clientError);
    return;
  }

  const params = new URLSearchParams({ amount, from, to });

  // Reflect the current state in the URL without navigating, so the page
  // can be shared/reloaded straight into this conversion.
  if (window.history && window.history.replaceState) {
    window.history.replaceState(null, "", `/convert?${params.toString()}`);
  }

  try {
    const res = await fetch(`/convert?${params.toString()}`, {
      headers: { Accept: "application/json" },
    });
    const data = await res.json();
    if (seq !== requestSeq) return; // superseded by a newer request
    if (!res.ok) {
      renderError(data.error || "Something went wrong. Please try again.");
      return;
    }
    renderResult(data, to, from);
    renderChart(data.chartData ? data.chartData.map((p) => ({ date: p.date, rate: p.rate })) : null);
    renderChartHeader(from, to, data.rate, data.timestamp, data.percentChange);
    if (heroHeading && data.heading) heroHeading.textContent = data.heading;
  } catch (err) {
    if (seq !== requestSeq) return;
    renderError("Could not reach the exchange rate service. Please try again shortly.");
  }
}

if (amountInput) {
  amountInput.addEventListener("input", () => scheduleUpdate(false));
}
