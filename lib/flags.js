// Maps a currency code to a flagcdn.com country code for the small flag
// icons in the dropdowns. Currency codes aren't country codes (EUR isn't a
// country, several currencies are shared across countries), so this is a
// best-effort visual touch, not authoritative data — a handful of known
// exceptions are listed explicitly, everything else falls back to the
// currency code's first two letters, which happens to line up with the
// right country for most major currencies (USD -> US, MXN -> MX, JPY -> JP).
const EXCEPTIONS = {
  EUR: "eu",
  XAF: "cm", // Central African CFA franc - no single flag, default to a member state
  XOF: "sn", // West African CFA franc - same situation
  XCD: "ag", // East Caribbean dollar
  XPF: "pf", // CFP franc (French Pacific)
  XDR: "un", // IMF Special Drawing Rights - no country; falls back to a generic globe below
};

const NO_FLAG = new Set(["XDR", "XAG", "XAU", "XPT", "XPD"]); // precious metals / SDR: no meaningful flag

function getFlagUrl(currencyCode) {
  if (NO_FLAG.has(currencyCode)) {
    return null;
  }
  const countryCode = EXCEPTIONS[currencyCode] || currencyCode.slice(0, 2).toLowerCase();
  return `https://flagcdn.com/24x18/${countryCode}.png`;
}

module.exports = { getFlagUrl };
