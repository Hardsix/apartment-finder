// For the browser's JS tool on a njuskalo search-results page.
// Reads the regular result rows (agency showcases and the unrelated
// "latest ads" strip have no date and are skipped).
//
// Step A - set KNOWN = null: returns just "code:price" pairs.
// Step B - set KNOWN = {"<code>": <storedPrice>, ...} from POST /apartment/known:
//          returns full rows only for listings that are new or whose price
//          differs, as lines  code;;slug;;title;;priceEuros;;squareMeters;;location
//          plus the codes that are unchanged.
(() => {
  const KNOWN = null;
  const seen = {};
  const rows = [];
  for (const a of document.querySelectorAll('a[href*="-oglas-"]')) {
    const href = a.getAttribute("href");
    const m = href.match(/^\/nekretnine\/.*-oglas-(\d+)/);
    if (!m || seen[m[1]]) continue;
    const li = a.closest("li,article");
    if (!li) continue;
    const text = (li.innerText || "").replace(/\s+/g, " ").trim();
    const date = text.match(/(\d{2})\.(\d{2})\.(\d{4})\./);
    const price = text.match(/([\d.]+)(?:,\d+)? €/);
    if (!date || !price) continue;
    seen[m[1]] = 1;
    const area = text.match(/Stambena površina ([\d.]+) m²/);
    rows.push({
      code: m[1],
      slug: href.replace("/nekretnine/", ""),
      title: a.innerText.trim().replace(/;;/g, ";"),
      price: Number(price[1].replace(/\./g, "")),
      area: area ? Number(area[1]) : "",
      location: (text.split(/\d{4}\. /)[1] || "").split(/ (?:Tip kuće|Stambena)/)[0].slice(0, 60),
    });
  }
  const total = (document.body.innerText.match(/([\d.]+) oglasa/) || [])[1];
  if (!KNOWN) {
    return JSON.stringify({ total, pairs: rows.map((r) => `${r.code}:${r.price}`).join(",") });
  }
  const changed = rows.filter((r) => KNOWN[r.code] === undefined || Number(KNOWN[r.code]) !== r.price);
  return JSON.stringify({
    total,
    unchangedCodes: rows.filter((r) => !changed.includes(r)).map((r) => r.code).join(","),
    lines: changed.map((r) => [r.code, r.slug, r.title, r.price, r.area, r.location].join(";;")),
  });
})()
