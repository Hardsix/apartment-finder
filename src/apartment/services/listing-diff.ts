import * as _ from "lodash";
import { Apartment } from "../entities/apartment.entity";
import { ApartmentFieldChanges } from "../entities/apartment-history.entity";

/** Fields whose changes are recorded in the history. */
export const TRACKED_FIELDS = [
  "name",
  "url",
  "priceEuros",
  "squareMeters",
  "bedroomCount",
  "hasParking",
  "hasGarage",
  "description",
  "city",
  "neighbourhood",
  "locationInNeighbourhood",
  "floor",
  "yearBuilt",
  "yearRenovated",
  "bathroomCount",
  "landSquareMeters",
] as const;

/** Stored when supplied, but a change is not a history event. */
export const UNTRACKED_FIELDS = ["propertyType", "searchProfile", "meta"] as const;

/** Fields a caller may supply; everything else is managed by the service. */
const WRITABLE_FIELDS = [
  ...TRACKED_FIELDS,
  ...UNTRACKED_FIELDS,
  "advertisementCode",
  "source",
];

function isMissing(value: any): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "number" && Number.isNaN(value))
  );
}

function isSame(a: any, b: any): boolean {
  if (typeof a === "number" || typeof b === "number") {
    return Number(a) === Number(b);
  }
  return a === b;
}

/**
 * Compares what is stored with what was just read. A field missing from the
 * new reading is not a change: the parsers drop fields they could not read.
 */
export function diffListing(
  existing: Partial<Apartment>,
  incoming: Partial<Apartment>
): ApartmentFieldChanges {
  const changes: ApartmentFieldChanges = {};
  for (const field of TRACKED_FIELDS) {
    const to = incoming[field];
    if (isMissing(to)) continue;
    const from = existing[field];
    if (isMissing(from) || !isSame(from, to)) {
      changes[field] = { from: isMissing(from) ? null : from, to };
    }
  }
  return changes;
}

export function pickWritable(incoming: Partial<Apartment>): Partial<Apartment> {
  return _.omitBy(_.pick(incoming, WRITABLE_FIELDS), isMissing) as Partial<Apartment>;
}

export function sourceFromUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (/njuskalo\.hr/i.test(url)) return "njuskalo";
  if (/index\.hr/i.test(url)) return "index";
  return undefined;
}

export function toValidDate(value: any): Date | undefined {
  if (isMissing(value)) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function snapshotOf(apartment: Partial<Apartment>): any {
  return _.omit(apartment, ["meta"]);
}
