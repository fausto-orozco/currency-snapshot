// Custom searchable currency dropdown, replacing the native <select>.
// Native selects can't show flag icons or a search box inside the list,
// which is the whole reason this exists (scrolling through 165 currencies
// with no search was the v1 complaint this replaces).
//
// Mirrors lib/flags.js's logic — duplicated rather than shared, since this
// project has no bundler/build step to share a module between server and
// browser <script> tags.
const FLAG_EXCEPTIONS = { EUR: "eu", XAF: "cm", XOF: "sn", XCD: "ag", XPF: "pf" };
const FLAG_NO_FLAG = new Set(["XDR", "XAG", "XAU", "XPT", "XPD"]);
const FLAG_FALLBACK =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 30'><rect width='40' height='30' rx='3' fill='%23EDEFFB'/><circle cx='20' cy='15' r='10' fill='none' stroke='%238A8FA3' stroke-width='1.4'/><path d='M10 15h20M20 5c3.5 3 3.5 17 0 20M20 5c-3.5 3-3.5 17 0 20' stroke='%238A8FA3' stroke-width='1.1' fill='none'/></svg>";

function flagUrl(code) {
  if (FLAG_NO_FLAG.has(code)) return FLAG_FALLBACK;
  const cc = FLAG_EXCEPTIONS[code] || code.slice(0, 2).toLowerCase();
  return `https://flagcdn.com/w40/${cc}.png`;
}

const POPULAR_CODES = ["USD", "EUR", "GBP", "MXN", "CAD"];

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

// Sets up one dropdown for a field ("from" or "to"). Expects the markup
// produced by views/partials/form.ejs: a `.currency-dropdown[data-field]`
// wrapper containing a trigger button, a hidden <input> holding the actual
// value, and a panel with a search box + results list.
function initCurrencyDropdown(fieldName) {
  const root = document.querySelector(`.currency-dropdown[data-field="${fieldName}"]`);
  if (!root) return null;

  const trigger = root.querySelector(".dropdown-trigger");
  const panel = root.querySelector(".dropdown-panel");
  const searchInput = root.querySelector(".dropdown-search");
  const list = root.querySelector(".dropdown-list");
  const hiddenInput = root.querySelector("input[type=hidden]");
  const flagImg = root.querySelector(".dropdown-flag");
  const codeEl = root.querySelector(".dropdown-code");
  const nameEl = root.querySelector(".dropdown-name");

  const currencies = window.__currencies || {};
  const entries = Object.entries(currencies);

  let visibleRows = [];
  let activeIndex = -1;

  function rowHtml(code, name) {
    const selected = hiddenInput.value === code;
    return `
      <button type="button" class="dropdown-row${selected ? " selected" : ""}" role="option"
              id="${fieldName}-option-${code}" data-code="${code}" aria-selected="${selected}">
        <img class="flag" src="${flagUrl(code)}" alt="${escapeHtml(name)}">
        <span class="dropdown-row-code">${code}</span>
        <span class="dropdown-row-name">${escapeHtml(name)}</span>
        ${selected ? '<svg class="dropdown-check" width="14" height="11" viewBox="0 0 14 11" aria-hidden="true"><path d="M1 5.5 5 9.5 13 1.5" stroke="#006ce0" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ""}
      </button>`;
  }

  function defaultRowsHtml() {
    const popular = POPULAR_CODES.filter((code) => currencies[code]);
    const rest = entries
      .filter(([code]) => !POPULAR_CODES.includes(code))
      .sort((a, b) => a[0].localeCompare(b[0]));
    return (
      '<div class="dropdown-section-label">Popular</div>' +
      popular.map((code) => rowHtml(code, currencies[code])).join("") +
      '<div class="dropdown-section-label">All currencies</div>' +
      rest.map(([code, name]) => rowHtml(code, name)).join("")
    );
  }

  function filteredRowsHtml(query) {
    const q = query.trim().toLowerCase();
    // Matches anywhere in the code or name, not just the start — so
    // "peso" finds MXN/ARS/etc, not just currencies whose name starts
    // with "peso".
    const matches = entries
      .filter(([code, name]) => code.toLowerCase().includes(q) || name.toLowerCase().includes(q))
      .sort((a, b) => a[0].localeCompare(b[0]));
    if (matches.length === 0) {
      return `<p class="dropdown-empty">No currencies match "${escapeHtml(query)}"</p>`;
    }
    return matches.map(([code, name]) => rowHtml(code, name)).join("");
  }

  function render(query) {
    list.innerHTML = query ? filteredRowsHtml(query) : defaultRowsHtml();
    visibleRows = Array.from(list.querySelectorAll(".dropdown-row"));
    activeIndex = -1;
    searchInput.removeAttribute("aria-activedescendant");
  }

  function setActive(index) {
    if (visibleRows.length === 0) return;
    if (activeIndex >= 0 && visibleRows[activeIndex]) {
      visibleRows[activeIndex].classList.remove("active");
    }
    activeIndex = index;
    const row = visibleRows[activeIndex];
    row.classList.add("active");
    row.scrollIntoView({ block: "nearest" });
    searchInput.setAttribute("aria-activedescendant", row.id);
  }

  function moveActive(delta) {
    if (visibleRows.length === 0) return;
    const next = (activeIndex + delta + visibleRows.length) % visibleRows.length;
    setActive(next);
  }

  // Updates the trigger's flag/code/name and the hidden input's value.
  // `dispatch: false` is used by the swap button, which updates both
  // dropdowns at once and fires a single change afterward instead of two.
  function setValue(code, { dispatch = true } = {}) {
    const name = currencies[code] || code;
    hiddenInput.value = code;
    codeEl.textContent = code;
    nameEl.textContent = name;
    flagImg.src = flagUrl(code);
    flagImg.alt = name;
    if (dispatch) {
      hiddenInput.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function openPanel() {
    panel.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    searchInput.value = "";
    render("");
    searchInput.focus();
    document.addEventListener("click", onDocumentClick);
  }

  function closePanel() {
    if (panel.hidden) return;
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    document.removeEventListener("click", onDocumentClick);
  }

  function onDocumentClick(e) {
    if (!root.contains(e.target)) closePanel();
  }

  trigger.addEventListener("click", () => {
    if (panel.hidden) openPanel(); else closePanel();
  });

  trigger.addEventListener("keydown", (e) => {
    if (panel.hidden && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      openPanel();
    }
  });

  searchInput.addEventListener("input", () => render(searchInput.value));

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closePanel();
      trigger.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      moveActive(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveActive(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const row = activeIndex >= 0 ? visibleRows[activeIndex] : visibleRows[0];
      if (row) {
        setValue(row.dataset.code);
        closePanel();
        trigger.focus();
      }
    }
  });

  list.addEventListener("click", (e) => {
    const row = e.target.closest(".dropdown-row");
    if (!row) return;
    setValue(row.dataset.code);
    closePanel();
    trigger.focus();
  });

  return {
    getValue: () => hiddenInput.value,
    setValue: (code) => setValue(code, { dispatch: false }),
  };
}
