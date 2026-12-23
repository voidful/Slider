/* Builds the deck, and with --pdf prints every slide to a PDF page.
   node scripts/export-static.mjs [--out dist] [--pdf] [--pdf-path deck.pdf] */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? (args[args.indexOf(name) + 1] ?? fallback) : fallback);
const outDir = resolve(option("--out", "dist"));
const pdfPath = resolve(option("--pdf-path", "deck.pdf"));

function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, { stdio: "inherit", shell: process.platform === "win32" && command === "npx", ...options });
  if (result.error || result.status !== 0) {
    if (result.error) console.error(result.error.message);
    process.exit(result.status || 1);
  }
}

function findChrome() {
  const windows = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .flatMap((base) => [`${base}\\Google\\Chrome\\Application\\chrome.exe`, `${base}\\Microsoft\\Edge\\Application\\msedge.exe`]);
  const paths = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ...windows,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
  ];
  const found = paths.find((path) => path && existsSync(path));
  if (found || process.platform === "win32") return found;
  return ["google-chrome", "chromium", "chromium-browser", "microsoft-edge"].find((name) => spawnSync("which", [name]).status === 0);
}

run("npx", ["vite", "build", "--outDir", outDir]);
writeFileSync(resolve(outDir, "slider-export-manifest.json"), JSON.stringify({ exportedAt: new Date().toISOString(), staticDir: outDir, entry: resolve(outDir, "index.html") }, null, 2));
console.log(`Open ${resolve(outDir, "index.html")} with a double click, or put the folder on any static host.`);

if (!args.includes("--pdf")) process.exit(0);

const chrome = findChrome();
if (!chrome) {
  console.error("No Chrome, Chromium, or Edge was found. Set CHROME_PATH, or open the deck in a browser and print it (Ctrl or Cmd + P) to a PDF.");
  process.exit(1);
}

mkdirSync(dirname(pdfPath), { recursive: true });
rmSync(pdfPath, { force: true });
run(chrome, [
  "--headless=new",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), // Chrome refuses to sandbox the root user of a container
  "--no-pdf-header-footer",
  "--virtual-time-budget=15000", // math and figures finish loading before the page is printed
  `--print-to-pdf=${pdfPath}`,
  `${pathToFileURL(resolve(outDir, "index.html"))}?print`,
]);
if (!existsSync(pdfPath) || statSync(pdfPath).size < 1000) {
  console.error("Chrome wrote no PDF. Open the deck in a browser and print it (Ctrl or Cmd + P) instead.");
  process.exit(1);
}
console.log(`Wrote ${pdfPath}`);
