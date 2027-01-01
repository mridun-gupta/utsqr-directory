import { createHash } from "node:crypto";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

/** Copies the QR images into the build and writes a versioned service worker. */
function siteAssets(): Plugin {
  let bundled: string[] = [];
  return {
    name: "site-assets",
    apply: "build",
    writeBundle(_, bundle) {
      bundled = Object.keys(bundle);
    },
    closeBundle() {
      cpSync("qr_codes", "dist/qr_codes", { recursive: true });
      const files = ["./", ...new Set([...bundled, "privacy.html", "disclaimer.html", "data/stations.json", "manifest.webmanifest", "assets/icons/icon.svg"])];
      const hash = createHash("sha256");
      for (const file of files.slice(1)) hash.update(readFileSync(`dist/${file}`));
      const worker = readFileSync("src/sw.js", "utf8")
        .replace("__VERSION__", hash.digest("hex").slice(0, 10))
        .replace("__FILES__", JSON.stringify(files));
      writeFileSync("dist/sw.js", worker);
    },
  };
}

export default defineConfig({
  base: "./",
  build: { rollupOptions: { input: ["index.html", "privacy.html", "disclaimer.html"] } },
  plugins: [siteAssets()],
});
