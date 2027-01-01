// Decodes every QR image. Fails if one cannot be read or two stations share a value.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readBarcodes } from "zxing-wasm/reader";

const seen = new Map();
const problems = [];
let total = 0;

for (const state of readdirSync("qr_codes")) {
  for (const file of readdirSync(join("qr_codes", state))) {
    const path = `qr_codes/${state}/${file}`;
    total += 1;
    const [result] = await readBarcodes(new Uint8Array(readFileSync(path)), { formats: ["QRCode"] });
    if (!result?.isValid) problems.push(`Unreadable: ${path}`);
    else if (seen.has(result.text)) problems.push(`Same code: ${path} and ${seen.get(result.text)}`);
    else seen.set(result.text, path);
  }
}

console.log(`${total} images checked, ${problems.length} problems.`);
if (problems.length) {
  console.log(problems.join("\n"));
  process.exit(1);
}
