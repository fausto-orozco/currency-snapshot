// Maps a currency code to a flagcdn.com country code for the flag icons in
// the currency dropdown. Currency codes aren't country codes (EUR isn't a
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
};

const NO_FLAG = new Set(["XDR", "XAG", "XAU", "XPT", "XPD"]); // precious metals / SDR: no meaningful flag

// A plain globe icon (real SVG, not an emoji) for the handful of currencies
// with no sensible country flag — emoji regional-indicator flags are the
// thing we're deliberately avoiding, since Windows often fails to render
// them and shows the raw two-letter code as text instead.
const FALLBACK_FLAG =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 30'><rect width='40' height='30' rx='3' fill='%23EDEFFB'/><circle cx='20' cy='15' r='10' fill='none' stroke='%238A8FA3' stroke-width='1.4'/><path d='M10 15h20M20 5c3.5 3 3.5 17 0 20M20 5c-3.5 3-3.5 17 0 20' stroke='%238A8FA3' stroke-width='1.1' fill='none'/></svg>";

// Uses flagcdn.com's width-based path (auto height) so the same URL works
// for both the compact trigger flag and the larger dropdown-row flags —
// sizing is handled with CSS instead of requesting two different assets.
function getFlagUrl(currencyCode) {
  if (NO_FLAG.has(currencyCode)) {
    return FALLBACK_FLAG;
  }
  const countryCode = EXCEPTIONS[currencyCode] || currencyCode.slice(0, 2).toLowerCase();
  return `https://flagcdn.com/w40/${countryCode}.png`;
}

module.exports = { getFlagUrl };
