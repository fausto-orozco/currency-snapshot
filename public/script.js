// Mobile nav toggle
const hamburger = document.getElementById("hamburger-toggle");
const primaryLinks = document.getElementById("primary-links");
if (hamburger && primaryLinks) {
  hamburger.addEventListener("click", () => {
    const isOpen = primaryLinks.classList.toggle("open");
    hamburger.setAttribute("aria-expanded", String(isOpen));
  });
}

// Keep each currency select's flag preview in sync with the chosen option.
function syncFlag(selectEl, flagImgEl) {
  if (!selectEl || !flagImgEl) return;
  const option = selectEl.options[selectEl.selectedIndex];
  if (option && option.dataset.flag) {
    flagImgEl.src = option.dataset.flag;
    flagImgEl.alt = option.textContent.replace(/^[A-Z]{3} - /, "");
  }
}

const amountInput = document.getElementById("amount");
const fromSelect = document.getElementById("from");
const toSelect = document.getElementById("to");
const fromFlag = document.getElementById("from-flag");
const toFlag = document.getElementById("to-flag");
const resultSection = document.getElementById("result-section");
const heroHeading = document.getElementById("hero-heading");
const chartWrap = document.getElementById("chart-wrap");

if (fromSelect) fromSelect.addEventListener("change", () => { syncFlag(fromSelect, fromFlag); scheduleUpdate(true); });
if (toSelect) toSelect.addEventListener("change", () => { syncFlag(toSelect, toFlag); scheduleUpdate(true); });

// Swap the "from" and "to" selections, then trigger an immediate update —
// a swap is a deliberate action, not something to debounce.
const swapBtn = document.getElementById("swap-btn");
if (swapBtn && fromSelect && toSelect) {
  swapBtn.addEventListener("click", () => {
    const temp = fromSelect.value;
    fromSelect.value = toSelect.value;
    toSelect.value = temp;
    syncFlag(fromSelect, fromFlag);
    syncFlag(toSelect, toFlag);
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
        borderColor: "#34C759",
        backgroundColor: "rgba(52, 199, 89, 0.1)",
        fill: true,
        tension: 0.3,
        pointRadius: 0,
        borderWidth: 2,
      }],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: { x: { display: false }, y: { display: false } },
    },
  });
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
  if (!resultSection) return;
  const [intPart, decPart] = String(data.result).split(".");
  resultSection.dataset.error = "false";
  resultSection.innerHTML = `
    <p class="result-figure" id="result-figure">
      <span class="result-integer" id="result-integer">${intPart}</span><span class="result-decimals" id="result-decimals">.${decPart || "00"}</span>
      <span class="result-code" id="result-code">${to}</span>
    </p>
    <p class="rate-line" id="rate-line">1.00 ${from} = ${data.rate} ${to}</p>
    <p class="freshness-caption" id="freshness-caption">Rate as of ${data.timestamp}</p>
    <p class="disclaimer">Rates provided by Frankfurter (European Central Bank reference rates). For informational purposes only.</p>
    ${data.contextLine ? `<p class="context-line" id="context-line">${data.contextLine}</p>` : ""}
  `;
  // Brief fade so the updated figure doesn't just snap to the new value.
  resultSection.classList.remove("fade-update");
  void resultSection.offsetWidth;
  resultSection.classList.add("fade-update");
}

function renderError(message) {
  if (!resultSection) return;
  resultSection.dataset.error = "true";
  resultSection.innerHTML = `<p class="inline-error" id="inline-error" role="alert">${message}</p>`;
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
      renderChart(null);
      return;
    }
    renderResult(data, to, from);
    renderChart(data.chartData ? data.chartData.map((p) => ({ date: p.date, rate: p.rate })) : null);
    if (heroHeading && data.heading) heroHeading.textContent = data.heading;
  } catch (err) {
    if (seq !== requestSeq) return;
    renderError("Could not reach the exchange rate service. Please try again shortly.");
  }
}

if (amountInput) {
  amountInput.addEventListener("input", () => scheduleUpdate(false));
}
