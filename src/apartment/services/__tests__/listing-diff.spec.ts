import { diffListing, pickWritable, sourceFromUrl } from "../listing-diff";

describe("diffListing", () => {
  const stored: any = {
    name: "Stan 50 m2",
    priceEuros: 150000,
    squareMeters: 50.5,
    floor: 2,
    yearBuilt: null,
  };

  it("reports nothing when the reading matches", () => {
    expect(
      diffListing(stored, { name: "Stan 50 m2", priceEuros: 150000, squareMeters: 50.5 })
    ).toEqual({});
  });

  it("reports a price change with old and new value", () => {
    expect(diffListing(stored, { priceEuros: 139000 })).toEqual({
      priceEuros: { from: 150000, to: 139000 },
    });
  });

  it("ignores fields the parser could not read", () => {
    expect(
      diffListing(stored, { floor: undefined, name: null, squareMeters: NaN } as any)
    ).toEqual({});
  });

  it("treats numeric strings and numbers as equal", () => {
    expect(diffListing({ priceEuros: "150000" } as any, { priceEuros: 150000 })).toEqual({});
  });

  it("reports a field that was empty and is now known", () => {
    expect(diffListing(stored, { yearBuilt: 1987 })).toEqual({
      yearBuilt: { from: null, to: 1987 },
    });
  });
});

describe("pickWritable / sourceFromUrl", () => {
  it("drops fields the service manages itself", () => {
    expect(
      pickWritable({ id: "x", name: "a", delistedAt: new Date(), checkFailures: 9 } as any)
    ).toEqual({ name: "a" });
  });

  it("recognises both sites", () => {
    expect(sourceFromUrl("https://www.njuskalo.hr/nekretnine/x-oglas-1")).toBe("njuskalo");
    expect(sourceFromUrl("https://www.index.hr/oglasi/x/oid/1")).toBe("index");
    expect(sourceFromUrl("https://example.com")).toBeUndefined();
  });
});
