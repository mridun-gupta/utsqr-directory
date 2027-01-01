// Rebuilds data/station-names.json from OpenStreetMap (ODbL, (c) OpenStreetMap contributors).
// Usage: npm run data:names            (queries the Overpass API)
//        npm run data:names -- raw.json (reuses a saved Overpass response)
import { readFileSync, writeFileSync } from "node:fs";

const QUERY = `[out:json][timeout:150];area["ISO3166-1"="IN"][admin_level=2]->.in;
nwr["railway"~"^(station|halt)$"]["ref"](area.in);out center tags;`;

async function load() {
  if (process.argv[2]) return JSON.parse(readFileSync(process.argv[2], "utf8"));
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "User-Agent": "utsqr-directory-build" },
    body: new URLSearchParams({ data: QUERY }),
  });
  if (!res.ok) throw new Error(`Overpass returned ${res.status}`);
  return res.json();
}

const round = (n) => Math.round(n * 1e4) / 1e4;
const names = {};
// Main-line stations win over metro or monorail nodes that reuse a code.
const rank = (t) => (t.station === "subway" || t.station === "light_rail" || t.station === "monorail" ? 1 : 0);
const response = await load();
// Overpass reports a timeout or memory limit in "remark" and returns partial data.
if (response.remark) throw new Error(`Incomplete Overpass response: ${response.remark}`);
const elements = response.elements.sort((a, b) => rank(a.tags) - rank(b.tags) || a.id - b.id);

for (const el of elements) {
  const name = el.tags["name:en"] ?? el.tags.name;
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (!name || lat === undefined) continue;
  for (const ref of el.tags.ref.split(";")) {
    const code = ref.trim().toUpperCase();
    if (/^[A-Z0-9]{1,6}$/.test(code)) names[code] ??= [name, round(lat), round(lon)];
  }
}

const sorted = Object.fromEntries(Object.entries(names).sort(([a], [b]) => a.localeCompare(b)));
const lines = Object.entries(sorted).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`);
writeFileSync("data/station-names.json", `{\n${lines.join(",\n")}\n}\n`);
console.log(`Wrote ${lines.length} station names.`);
