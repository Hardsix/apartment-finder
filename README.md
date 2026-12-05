## Description

Project that finds apartments for sale fitting various search criteria, on real estate ad sites in Croatia.

Can be generalized more by adding more providers that cover other sites, or providers that cover other types of ads - not just real estate sales.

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

## Refreshing stored listings

Hourly at :08 the app re-reads a batch of listings already in the database,
least recently checked first. Only an HTTP 404/410 marks a listing as delisted;
a page that can't be read counts as a failed check, and a run stops after three
failed checks in a row. Settings (`.env`): `REFRESH_ENABLED`,
`REFRESH_BATCH_SIZE`, `REFRESH_MIN_AGE_HOURS`.

```bash
# run one batch now
curl -X POST localhost:3000/scraperJob/refresh
```
