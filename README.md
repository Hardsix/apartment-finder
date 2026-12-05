## Description

Database and API for tracking property listings (flats, houses, weekend houses) and
their history. Listings are posted to the API by a once-a-day check described in
`daily-check/RUNBOOK.md`; the app itself does not fetch anything from ad sites.

## Installation

Create .env file with contents according to .env.example

```bash
$ npm install
```

## Running the app

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Test

```bash
# unit tests
$ npm run test
```

## Listing history

`apartment` holds the current state of each listing. Every change is appended to
`apartment_history` (`created`, `price_changed`, `updated`, `delisted`, `relisted`)
with the old and new values and a snapshot. Nothing is written when a check finds
the listing unchanged.

Lifecycle columns on `apartment`: `publishedAt` / `siteUpdatedAt` (dates shown by
the site, when available), `firstSeenAt`, `lastSeenAt`, `lastCheckedAt`,
`lastChangedAt`, `delistedAt`, `checkFailures`.

```bash
# history of one listing
curl localhost:3000/apartment/<id>/history
```

```sql
-- price drops in the last 30 days
select a.name, a.url, h."previousPriceEuros", h."priceEuros", h."observedAt"
from apartment_history h join apartment a on a.id = h."apartmentId"
where h."eventType" = 'price_changed'
  and h."priceEuros" < h."previousPriceEuros"
  and h."observedAt" > now() - interval '30 days'
order by h."observedAt" desc;
```
