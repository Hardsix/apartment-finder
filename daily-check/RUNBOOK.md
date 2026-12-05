# Daily property check

A once-a-day look at a handful of saved searches for one household (paths below
are relative to the repo root), done in the
browser at a normal pace, saved to the local apartment-finder database, ending in
a short digest. This is not a crawl: read the first results page of each search
(newest first), a second page only if every row on the first was new, and open at
most 12 listing pages per run.

**If a site shows a CAPTCHA, a "verify you are human" page, a block page or a
login wall: stop using that site for this run, do not try to get around it, and
say so at the top of the digest.** Decline non-essential cookies if a consent
banner appears. Never use the app's old stealth scraper (`/scraperJob/...`).

## 1. Make sure the backend is up

```bash
curl -s -m 5 localhost:3000/_health/readiness
```

Expect `OK!`. If not:

1. `docker info` - if Docker isn't running: `open -ga Docker`, wait up to 2 min.
2. `launchctl kickstart -k gui/$(id -u)/com.user.apartment-finder` (the launch
   agent runs `start-apartment-finder.sh`, which starts the Postgres container
   and then `node dist/main`). Wait up to 60 s and re-check health.
3. If still down, read the end of ``startup.log` in the repo root`,
   fix what it names if it is simple (e.g. `npm run build` when `dist/` is
   missing), otherwise skip saving, still do the digest from what you read, and
   report the problem first.

## 2. Searches

The saved searches live in `daily-check/local/profile.md`, which is not in git
because it describes one household's budget and wishes. It has a table of
`searchProfile | propertyType | URL` (njuskalo result pages sorted newest first,
e.g. `https://www.njuskalo.hr/prodaja-stanova/zagreb?price%5Bmax%5D=...&sort=new`)
and may name index.hr as an optional second source.

The date shown on a njuskalo result row is the last renewal, not the original
publication, so "new" means "not in the database yet", not "dated today".

## 3. For each search

1. Open the URL in the built-in browser.
2. Run `extract-njuskalo.js` with `KNOWN = null` -> `code:price` pairs.
3. Ask the app which codes it knows:
   `curl -s -X POST localhost:3000/apartment/known -H 'Content-Type: application/json' -d '{"advertisementCodes":["..."]}'`
4. Run the snippet again with `KNOWN = {code: storedPrice, ...}` -> full lines for
   new / price-changed listings only, plus `unchangedCodes`.
5. Append the lines under the search's `#profile type` header in a scratch file.
6. Mark the unchanged ones:
   `curl -s -X POST localhost:3000/apartment/seen -H 'Content-Type: application/json' -d '{"advertisementCodes":[...]}'`

After all searches: `python3 daily-check/post-rows.py <scratch file>`.
It prints how many were new and which had a price change.

## 4. Look closer at the promising ones

From the new and price-changed listings pick the ones worth a visit by the
criteria below (at most 12), open each listing page, read it, and save the
details with `POST /apartment/batch` (same `advertisementCode` and `url`), filling
what the page states: `bedroomCount`, `bathroomCount`, `floor`, `yearBuilt`,
`yearRenovated`, `landSquareMeters`, `hasParking`, `hasGarage`, `city`,
`neighbourhood`, `locationInNeighbourhood`, a short `description` in your own
words, and `meta: {"assessment": "...", "checkedOn": "YYYY-MM-DD"}`.
If a listing page says the ad is gone: `POST /apartment/<id>/delisted`.

## 5. What they are looking for

Read the "What they are looking for" section of `daily-check/local/profile.md`.
Only the budget is a hard rule; weigh the rest as a combination.

## 6. Digest

Get everything that changed since the previous run:
`curl -s "localhost:3000/apartment/changes?since=<ISO time of previous run>"`
(use 26 hours ago if unsure).

Write it short, in English, most interesting first:

- One line on status (backend ok, sites read, anything blocked or skipped).
- **Worth a look** - up to 5: title, link, price, m2, EUR/m2, area, why it fits,
  the main doubt.
- **Price drops** - listing, old -> new price, link.
- **Also new** - one line each, grouped as flats / houses / weekend houses.
- Counts: new, price changes, removed.

Say when nothing new fits; don't pad.
