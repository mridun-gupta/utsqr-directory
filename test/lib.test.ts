import { describe, expect, it } from "vitest";
import { distanceKm, nearest, qrPath, search, toStations } from "../src/lib";

const stations = toStations({
  states: { DL: "Delhi", AP: "Andhra Pradesh", UP: "Uttar Pradesh" },
  stations: [
    ["BZA", "AP", 1, "Vijayawada Junction", 16.518, 80.62],
    ["NDLS", "DL", 1, "New Delhi", 28.643, 77.222],
    ["DLI", "DL", 1, "Old Delhi", 28.661, 77.228],
    ["PRN", "UP", 0, "", null, null],
    ["CSMT", "DL", 1, "Mumbai CSMT", null, null, "victoria"],
    ["NZM", "DL", 1, "Hazrat Nizamuddin Junction", null, null],
  ],
});
const codes = (list: { code: string }[]) => list.map((s) => s.code);

describe("search", () => {
  it("puts an exact code first", () => expect(codes(search(stations, "ndls"))).toEqual(["NDLS"]));
  it("matches words inside a name", () => expect(codes(search(stations, "delhi"))).toEqual(["DLI", "NDLS"]));
  it("filters by state", () => expect(codes(search(stations, "", "AP"))).toEqual(["BZA"]));
  it("finds a renamed city by its old name", () => expect(codes(search(stations, "bombay"))).toEqual(["CSMT"]));
  it("finds a station by another name", () => expect(codes(search(stations, "victoria"))).toEqual(["CSMT"]));
  it("matches shortened words", () => expect(codes(search(stations, "h nizamuddin"))).toEqual(["NZM"]));
  it("forgives a spelling mistake", () => expect(codes(search(stations, "nizamudin"))).toEqual(["NZM"]));
  it("does not guess at nonsense", () => expect(search(stations, "zzzz")).toEqual([]));
  it("returns nothing for an empty query", () => expect(search(stations, "  ")).toEqual([]));
});

describe("location", () => {
  it("measures distance", () => expect(distanceKm(28.643, 77.222, 28.661, 77.228)).toBeCloseTo(2.1, 0));
  it("skips stations without coordinates", () => {
    expect(nearest(stations, 28.64, 77.22).map((n) => n.station.code)).toEqual(["NDLS", "DLI", "BZA"]);
  });
});

describe("qrPath", () => {
  it("builds the image path", () => expect(qrPath({ state: "DL", code: "NDLS" })).toBe("qr_codes/DL/NDLS.png"));
  it("avoids names Windows reserves", () => expect(qrPath({ state: "UP", code: "PRN" })).toBe("qr_codes/UP/PRN_.png"));
});
