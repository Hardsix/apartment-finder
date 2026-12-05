#!/usr/bin/env python3
"""Send search-result rows to the local app.

Input (stdin or file): lines of  code;;slug;;title;;priceEuros;;squareMeters[;;location]
grouped under headers  #<searchProfile> <propertyType>
The slug is the part of the njuskalo URL after /nekretnine/.
Already-known listings keep their profile; a row seen in two searches is sent once.
"""
import json, sys, urllib.request

API = "http://localhost:3000/apartment/batch"
src = open(sys.argv[1], encoding="utf-8") if len(sys.argv) > 1 else sys.stdin
profile = ptype = None
listings, seen = [], set()
for line in src:
    line = line.strip()
    if not line:
        continue
    if line.startswith("#"):
        profile, ptype = line[1:].split()
        continue
    code, slug, title, price, area = line.split(";;")[:5]
    if not area:
        print("SKIPPED (no size on results page, open the listing):", code, file=sys.stderr)
        continue
    if code in seen:
        continue
    seen.add(code)
    listings.append({
        "advertisementCode": code,
        "url": "https://www.njuskalo.hr/nekretnine/" + slug,
        "name": title,
        "priceEuros": int(float(price)),
        "squareMeters": float(area),
        "propertyType": ptype,
        "searchProfile": profile,
        "source": "njuskalo",
    })
req = urllib.request.Request(API, json.dumps({"listings": listings}).encode(), {"Content-Type": "application/json"})
results = json.load(urllib.request.urlopen(req, timeout=120))
summary = {"sent": len(listings), "new": 0, "price_changed": 0, "updated": 0, "unchanged": 0, "errors": 0}
for r in results:
    if r.get("error"):
        summary["errors"] += 1; print("ERROR", r, file=sys.stderr)
    elif r["isNewEntity"]:
        summary["new"] += 1
    elif "price_changed" in r["events"]:
        summary["price_changed"] += 1; print("PRICE CHANGED", r["advertisementCode"], r["id"])
    elif r["events"]:
        summary["updated"] += 1
    else:
        summary["unchanged"] += 1
print(json.dumps(summary))
