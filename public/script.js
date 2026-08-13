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

const fromSelect = document.getElementById("from");
const toSelect = document.getElementById("to");
const fromFlag = document.getElementById("from-flag");
const toFlag = document.getElementById("to-flag");

if (fromSelect) fromSelect.addEventListener("change", () => syncFlag(fromSelect, fromFlag));
if (toSelect) toSelect.addEventListener("change", () => syncFlag(toSelect, toFlag));

// Swap the "from" and "to" selections.
const swapBtn = document.getElementById("swap-btn");
if (swapBtn && fromSelect && toSelect) {
  swapBtn.addEventListener("click", () => {
    const temp = fromSelect.value;
    fromSelect.value = toSelect.value;
    toSelect.value = temp;
    syncFlag(fromSelect, fromFlag);
    syncFlag(toSelect, toFlag);
  });
}
