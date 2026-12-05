// Real-use verification on the deployed copy: the upscale tool end to end
// (a 12MP source through the chunked enlarge + strip-sharpen path), the
// pricing billing toggle and first-month intro price, phone overflow and
// console errors. Run by verify_live:
//   node checks/verify-live.mjs <url>            (or VERIFY_LIVE_URL=<url>)
//   VERIFY_LIVE_ENGINE=chromium|firefox|webkit   (default chromium)
// The script reads no secrets and holds no credentials: it takes a public
// URL from argv or VERIFY_LIVE_URL and drives the site like a visitor.
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const results = [];
const note = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
};

const base = process.env.VERIFY_LIVE_URL || process.argv[2];
if (!base) {
  note("verify-live started", false, "no URL given — pass it as argv[2] or VERIFY_LIVE_URL");
  console.log(`VERIFY_LIVE (no url): ${results.length - 1}/${results.length} checks passed`);
  process.exit(2);
}

// A real-size test image (4000x3000 = 12MP): big enough that the job runs
// the progressive-doubling and strip-sharpening chunked path, not one draw.
async function makeFixture() {
  mkdirSync(".cache/fixtures", { recursive: true });
  const W = 4000;
  const H = 3000;
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
       <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
         <stop offset="0" stop-color="#274156"/><stop offset="1" stop-color="#ffc258"/>
       </linearGradient></defs>
       <rect width="${W}" height="${H}" fill="url(#g)"/>
       <circle cx="1200" cy="1050" r="390" fill="#f2ede3"/>
       <rect x="2400" y="600" width="930" height="750" fill="#1d3348"/>
     </svg>`
  );
  const path = ".cache/fixtures/photo-12mp.png";
  await sharp(svg)
    .composite(
      Array.from({ length: 1200 }, () => ({
        input: { create: { width: 3, height: 3, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0.25 } } },
        left: Math.floor(Math.random() * (W - 10)),
        top: Math.floor(Math.random() * (H - 10)),
      }))
    )
    .png({ compressionLevel: 6 })
    .toFile(path);
  return path;
}

const fixture = await makeFixture();
const errors = [];

const pw = await import("playwright");
const engine = process.env.VERIFY_LIVE_ENGINE || "chromium";
const browser = await pw[engine].launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(base + "/", { waitUntil: "networkidle" });
note("home loads", true);

// Tool visible on first screen
const run = page.locator(".run").first();
if ((await run.count()) === 0) {
  note("tool run control present", false);
} else {
  const box = await run.boundingBox();
  note("tool run control in first screen", !!box && box.y < 900, box ? `y=${Math.round(box.y)}` : "no box");
}

// Upload a real image. The readback must estimate the output before the job
// runs (parity T3) — real dimensions, never "… × … → … × …" placeholders.
const input = page.locator('input[type="file"]').first();
await input.setInputFiles(fixture);
try {
  await page.waitForFunction(
    () => {
      const nodes = document.querySelectorAll(".readback");
      const last = nodes[nodes.length - 1];
      return !!last && /\d+\s*×\s*\d+\s*→\s*\d+\s*×\s*\d+\s*px/.test(last.textContent ?? "");
    },
    null,
    { timeout: 15000 }
  );
  note("readback estimates output before run", true);
} catch {
  const nodes = await page.locator(".readback").allInnerTexts();
  note("readback estimates output before run", false, (nodes[nodes.length - 1] ?? "(none)").slice(0, 100));
}

// Never click a disabled run button: it must be clickable first.
try {
  await page.waitForFunction(
    () => {
      const b = document.querySelector(".run");
      return !!b && b.getAttribute("aria-disabled") === "false";
    },
    null,
    { timeout: 15000 }
  );
  note("run button enabled before click", true);
} catch {
  note("run button enabled before click", false, "aria-disabled was never false");
}
await run.click();

// The working phase must be visible while the job runs: the stage bar plus
// the remaining-time estimate beside it (parity T5). A 12MP job runs long
// enough to catch both; if the device is fast the note fails honestly.
const sawWorking = await page
  .waitForFunction(() => document.querySelector("[data-capability]")?.getAttribute("data-state") === "working", null, { timeout: 4000 })
  .then(
    () => true,
    () => false,
  );
const etaText = await page.locator(".eta").first().innerText({ timeout: 3000 }).catch(() => "");
note("working phase shows stage and remaining-time estimate", sawWorking && /remaining/i.test(etaText), `working=${sawWorking} eta="${etaText}"`);

try {
  // Terminal success state or the download link — never the always-present
  // .tool-result wrapper, which matches in every phase and would pass a
  // no-op run(). A 12MP job can take a while on a small runner.
  await page.waitForSelector('[data-state="success"], [data-state="result"], a[download]', { timeout: 150000 });
  note("tool reaches result state", true);
} catch {
  const state = await page
    .evaluate(() => document.querySelector("[data-capability]")?.getAttribute("data-state") ?? "none")
    .catch(() => "unknown");
  note("tool reaches result state", false, `no terminal state within 150s (data-state=${state})`);
}

// The result text must live in [data-tool-output] with real output pixels
// and an honest size (KB under 1MB, never "0.0 MB").
const output = await page
  .locator("[data-tool-output]")
  .first()
  .innerText({ timeout: 5000 })
  .catch(() => "");
note(
  "data-tool-output shows output px and size",
  /\d+\s*×\s*\d+\s*px/.test(output) && /(KB|MB)/.test(output),
  output.trim().slice(0, 100),
);

const dl = page.locator("a[download]").first();
note("download offered after result", (await dl.count()) > 0);

// The multiplier is constrained by the output size (PRD s2, parity T3): on
// this 12MP source 8x would be 32000 × 24000 px — beyond what a device
// canvas holds, so the chip must refuse to run it, snap to the largest
// multiplier that fits, say so beside the chips, and the job must still
// reach success. Where the ceiling sits is device-dependent (the same run
// snapped to 2x on a smaller runner), so the expectation is read from the
// tool's own note ("Using Nx, the largest that fits") rather than hardcoded.
// A run at a multiplier that cannot fit is exactly how the full-size sample
// failed before (capability_action_failed: observed error state).
await page.locator(".choose").last().click(); // "Enlarge another image" — the file stays loaded
const readbackText = async () =>
  ((await page.locator("p.readback").last().innerText({ timeout: 3000 }).catch(() => "")) || "").trim();
await page.locator('.chip[data-tool-input="scale"]', { hasText: "8x" }).first().click();
const chipNote = ((await page.locator(".chipnote").innerText({ timeout: 3000 }).catch(() => "")) || "").trim();
const snapped = Number((chipNote.match(/Using (\d+)x/i) ?? [])[1] ?? 0);
note(
  "over-limit 8x snaps with an honest note",
  /largest that fits/.test(chipNote) && /32000\s*×\s*24000/.test(chipNote) && snapped > 0 && snapped < 8,
  chipNote || "(no note)",
);
const pressedChip = ((await page.locator('.chip[data-tool-input="scale"][aria-pressed="true"]').innerText()) || "").trim();
note("snapped selection is the largest that fits", snapped > 0 && pressedChip === `${snapped}x`, pressedChip);
const fitW = 4000 * snapped;
const fitH = 3000 * snapped;
const rbConstrained = await readbackText();
note(
  "readback estimates the fitting output",
  new RegExp(`4000\\s*×\\s*3000\\s*→\\s*${fitW}\\s*×\\s*${fitH}\\s*px`).test(rbConstrained),
  rbConstrained.slice(0, 90),
);
await page.locator("button.run").click();
try {
  await page.waitForSelector('[data-state="success"], a[download]', { timeout: 150000 });
  const outText2 = await page.locator("[data-tool-output]").first().innerText({ timeout: 5000 }).catch(() => "");
  note(
    "full-size run at the constrained multiplier reaches success",
    new RegExp(`${fitW}\\s*×\\s*${fitH}\\s*px`).test(outText2),
    outText2.trim().slice(0, 90),
  );
} catch {
  const state = await page
    .evaluate(() => document.querySelector("[data-capability]")?.getAttribute("data-state") ?? "none")
    .catch(() => "unknown");
  note("full-size run at the constrained multiplier reaches success", false, `no success within 150s (data-state=${state})`);
}

// 16x appears only when the measured output still fits (parity T3).
const smallPath = ".cache/fixtures/icon-64.png";
await sharp({ create: { width: 64, height: 48, channels: 3, background: { r: 39, g: 65, b: 86 } } }).png().toFile(smallPath);
await page.locator(".choose").last().click();
await page.locator('input[type="file"]').first().setInputFiles(smallPath);
await page
  .waitForFunction(
    () => {
      const nodes = document.querySelectorAll("p.readback");
      return /\d+/.test(nodes[nodes.length - 1]?.textContent ?? "");
    },
    null,
    { timeout: 8000 },
  )
  .catch(() => {});
const chip16 = page.locator('.chip[data-tool-input="scale"]', { hasText: "16x" });
note("16x chip appears when the output fits", (await chip16.count()) === 1, `count=${await chip16.count()}`);
await chip16.click();
const rbSmall = await readbackText();
note("16x readback estimates 1024 × 768", /1024\s*×\s*768/.test(rbSmall), rbSmall.slice(0, 90));
await page.locator("button.run").click();
await page.waitForSelector('[data-state="success"], a[download]', { timeout: 60000 });
const outSmall = await page.locator("[data-tool-output]").first().innerText({ timeout: 5000 }).catch(() => "");
note("16x run reaches success with real pixels", /1024\s*×\s*768\s*px/.test(outSmall), outSmall.trim().slice(0, 90));

await page.goto(base + "/pricing/", { waitUntil: "networkidle" });
const planText = await page.locator("body").innerText();
// The intro price must be stated plainly — a regex like /7|\$15|\$13/ would
// match any stray digit and prove nothing.
note("pricing states the first-month intro price", /first month \$7|\$7 first month/i.test(planText), "");
const toggleCount = await page.locator(".billing-toggle button").count();
note("billing toggle present with monthly and annual", toggleCount === 2, `buttons=${toggleCount}`);
// The annual plan is shown by the toggle, not listed as a third card.
await page.locator(".billing-toggle button").nth(1).click();
const annualPrice = await page
  .locator(".plan.featured .plan-price")
  .innerText({ timeout: 5000 })
  .catch(() => "");
const annualTerms = await page
  .locator(".plan.featured .plan-terms")
  .innerText({ timeout: 5000 })
  .catch(() => "");
note(
  "annual toggle shows $13.25 a month, $159 yearly",
  /\$13\.25/.test(annualPrice) && /billed \$159 yearly/i.test(annualTerms),
  `${annualPrice.trim()} ${annualTerms.trim()}`,
);
const yearlyCards = await page.locator(".plan-name", { hasText: /yearly/i }).count();
note("annual is not a third card", yearlyCards === 0, `yearly cards=${yearlyCards}`);
// Checkout anchors come back when the owner connects payments (the build
// check free_first_entry_points refuses them before then); until that day the
// paid tier shows an honest "coming soon" CTA, and the intro price is on the page.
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
console.log(`VERIFY_LIVE ${base} [${engine}]: ${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
