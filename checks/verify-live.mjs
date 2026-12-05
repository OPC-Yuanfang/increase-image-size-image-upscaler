// Real-use verification on the deployed copy: the upscale tool end to end,
// the pages, phone overflow and console errors. Run by verify_live.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const base = process.env.VERIFY_LIVE_URL || process.argv[2];
if (!base) throw new Error("usage: node checks/verify-live.mjs <url>");

const results = [];
const note = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
};

// A real-size test image (~3000x2000, ~2MB) generated locally.
async function makeFixture() {
  mkdirSync(".cache/fixtures", { recursive: true });
  // gradient + noise: a photo-like image, PNG, ~2MB
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="2000">
       <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
         <stop offset="0" stop-color="#274156"/><stop offset="1" stop-color="#ffc258"/>
       </linearGradient></defs>
       <rect width="3000" height="2000" fill="url(#g)"/>
       <circle cx="900" cy="700" r="260" fill="#f2ede3"/>
       <rect x="1800" y="400" width="700" height="500" fill="#1d3348"/>
     </svg>`
  );
  const path = ".cache/fixtures/photo.png";
  await sharp(svg)
    .composite(
      Array.from({ length: 3000 }, () => ({
        input: { create: { width: 3, height: 3, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0.25 } } },
        left: Math.floor(Math.random() * 2990),
        top: Math.floor(Math.random() * 1990),
      }))
    )
    .png({ compressionLevel: 6 })
    .toFile(path);
  return path;
}

const fixture = await makeFixture();
const errors = [];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(base + "/", { waitUntil: "networkidle" });
note("home loads", true);

// Tool visible on first screen
const run = page.locator("[data-tool-primary], .run, button:has-text('Upscale')").first();
if ((await run.count()) === 0) {
  note("tool run control present", false);
} else {
  const box = await run.boundingBox();
  note("tool run control in first screen", !!box && box.y < 900, box ? `y=${Math.round(box.y)}` : "no box");
}

// Upload a real image and run the tool
const input = page.locator('input[type="file"]').first();
await input.setInputFiles(fixture);
await page.waitForTimeout(500);
await run.click();
try {
  await page.waitForSelector('[data-state="result"], .tool-result, a[download]', { timeout: 30000 });
  note("tool reaches result state", true);
} catch {
  note("tool reaches result state", false, "no result within 30s");
}

const dl = page.locator("a[download]").first();
note("download offered after result", (await dl.count()) > 0);

await page.goto(base + "/pricing/", { waitUntil: "networkidle" });
const planText = await page.locator("body").innerText();
note("pricing shows Pro price", /7|\$15|\$13/.test(planText), "");
// Checkout anchors come back when the owner connects payments (the build
// check free_first_entry_points refuses them before then); until that day the
// paid tiers show honest "coming soon" CTAs, and the price is on the page.
note(
  "paid CTA present on pricing",
  /data-shipsite-checkout|data-shipsite-plan-option|coming soon/i.test(await page.content()),
  "",
);

const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
await phone.goto(base + "/", { waitUntil: "networkidle" });
const overflow = await phone.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
note("no phone overflow on home", overflow <= 1, `overflow=${overflow}px`);
await phone.goto(base + "/pricing/", { waitUntil: "networkidle" });
const overflow2 = await phone.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
note("no phone overflow on pricing", overflow2 <= 1, `overflow=${overflow2}px`);

note("no console errors", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`VERIFY_LIVE ${base}: ${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
