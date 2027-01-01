// Adds station codes from their QR text, drawing a clean image for each.
// Usage: npm run add:codes -- codes.json
// codes.json: [{ "state": "AP", "code": "AKY", "name": "Akkurti", "payload": "<QR text>" }]
// A code that already has an image is skipped, never overwritten.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { writeBarcode } from "zxing-wasm/writer";

const states = JSON.parse(readFileSync("data/states.json", "utf8"));
const names = JSON.parse(readFileSync("data/extra-names.json", "utf8"));
const have = new Set(
  readdirSync("qr_codes").flatMap((s) => readdirSync(`qr_codes/${s}`).map((f) => f.replace(/_?\.png$/, ""))),
);
const RESERVED = /^(CON|PRN|AUX|NUL|COM\d|LPT\d)$/;
let added = 0;

for (const { state, code, name, payload } of JSON.parse(readFileSync(process.argv[2], "utf8"))) {
  if (!states[state] || !/^[A-Z0-9]{1,6}$/.test(code) || !/^[A-Za-z0-9+/]+=*$/.test(payload)) {
    throw new Error(`Bad entry: ${state} ${code}`);
  }
  if (have.has(code)) continue;
  const { image, error } = await writeBarcode(payload, { format: "QRCode", scale: -600, addQuietZones: true });
  if (!image) throw new Error(`${code}: ${error}`);
  mkdirSync(`qr_codes/${state}`, { recursive: true });
  writeFileSync(`qr_codes/${state}/${code}${RESERVED.test(code) ? "_" : ""}.png`, Buffer.from(await image.arrayBuffer()));
  if (name) names[code] = name;
  have.add(code);
  added += 1;
}

const lines = Object.keys(names).sort().map((k) => `${JSON.stringify(k)}:${JSON.stringify(names[k])}`);
writeFileSync("data/extra-names.json", `{\n${lines.join(",\n")}\n}\n`);
console.log(`Added ${added} codes. Now run: npm run verify:qr`);
