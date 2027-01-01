// Builds public/data/stations.json from the QR images and station names.
// Fails on a broken image, an unknown state folder or a duplicate code.
import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const PNG = "89504e470d0a1a0a";
const states = JSON.parse(readFileSync("data/states.json", "utf8"));
const names = JSON.parse(readFileSync("data/station-names.json", "utf8"));
const missing = JSON.parse(readFileSync("data/missing.json", "utf8"));

function isPng(path) {
  const head = Buffer.alloc(24);
  const fd = openSync(path, "r");
  const read = readSync(fd, head, 0, 24, 0);
  closeSync(fd);
  return read === 24 && head.subarray(0, 8).toString("hex") === PNG && head.readUInt32BE(16) >= 100;
}

const entries = new Map(); // code -> [code, state, hasQr, name, lat, lon]
const errors = [];

function add(state, code, hasQr) {
  if (entries.has(code)) errors.push(`${code} is listed in both ${entries.get(code)[1]} and ${state}`);
  const [name = "", lat = null, lon = null] = names[code] ?? [];
  entries.set(code, [code, state, hasQr ? 1 : 0, name, lat, lon]);
}

for (const dir of readdirSync("qr_codes")) {
  if (!states[dir]) errors.push(`Unknown state folder qr_codes/${dir}`);
  for (const file of readdirSync(join("qr_codes", dir))) {
    // Windows reserves names such as PRN and CON, so those files are stored as PRN_.png.
    const match = /^([A-Z0-9]+)_?\.png$/.exec(file);
    if (!match) errors.push(`Unexpected file qr_codes/${dir}/${file}`);
    else if (!isPng(join("qr_codes", dir, file))) errors.push(`Not a valid PNG: qr_codes/${dir}/${file}`);
    else add(dir, match[1], true);
  }
}
for (const [state, code] of missing) if (!entries.has(code)) add(state, code, false);

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

const stations = [...entries.values()].sort((a, b) => a[0].localeCompare(b[0]));
mkdirSync("public/data", { recursive: true });
writeFileSync("public/data/stations.json", JSON.stringify({ states, stations }));
const named = stations.filter((s) => s[3]).length;
console.log(`${stations.length} stations, ${stations.filter((s) => s[2]).length} with QR, ${named} named.`);
