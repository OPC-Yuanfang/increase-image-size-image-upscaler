// The site's user-facing strings, primary language (English). Tool copy stays
// honest: Real-ESRGAN v3 and pica are what actually run, inputs cap at 20 MB,
// batches at 10 images — never a claim the code cannot keep.

const primary = {
  // Chrome
  home: "Home",
  menuOpen: "Open menu",
  menuClose: "Close menu",
  themeToDark: "Switch to the dark theme",
  themeToLight: "Switch to the light theme",
  startUpscaling: "Start Upscaling →",
  skipToContent: "Skip to content",

  // Tool: workbench mode (Single / Batch)
  modeLabel: "Mode",
  modeSingle: "Single",
  modeBatch: "Batch",
  batchBadge: "Free",
  batchNote: "Batch is free too — up to 10 images, each result downloads on its own.",

  // Tool: engines
  engineLabel: "Engine",
  engineAi: "AI Super-Resolution",
  engineAiDesc: "Real-ESRGAN v3 in your browser — WebGPU, WASM fallback",
  engineFast: "Fast Resample",
  engineFastDesc: "pica Lanczos resampling — near-instant, no model download",

  // Tool: scale
  enlargeBy: "Target size",
  scale2x: "2×",
  scale4x: "4×",
  scaleHd: "HD · 1280 px",
  scale4k: "4K · 3840 px",
  chipLimit: "{label} is past what this device can honestly hold for this image.",
  chipNoFit: "This image is already at or past every target — it will be kept as is.",
  readback: "{inW} × {inH} → {outW} × {outH} px",

  // Tool: output format
  formatLabel: "Output format",
  formatPng: "PNG",
  formatJpg: "JPG",
  formatWebp: "WEBP",
  qualityLabel: "Quality",
  qualityValue: "{value}%",

  // Tool: drop zone
  dropZoneLabel: "Drop an image here, browse, or paste",
  dropTitle: "Drop files here",
  dropHint: "JPG, PNG or WebP · up to 20 MB each · batch up to 10",
  pasteHint: "Drop files, browse, or paste (Ctrl/Cmd+V)",
  uploadImage: "Upload Image",
  chooseImage: "Upload Image",
  changeImage: "Choose another image",
  selectedFile: "Selected: {name}",
  selectedFiles: "Selected: {count} images",
  removeImage: "Remove image",

  trustLine: "100% Free · No Watermark · Runs Locally in Browser",

  // Tool: demo scenes — static before/after pairs produced by the real model
  sceneLabel: "Scene",
  sceneGeneral: "General",
  scenePortrait: "Portrait",
  sceneProduct: "Product",
  sceneScenery: "Scenery",
  sceneArtwork: "Artwork",
  sceneText: "Text",
  demoMeta: "{inW} × {inH} → {outW} × {outH} px · {scale}× · Real-ESRGAN v3",
  trySample: "Try this sample →",

  // Tool: run
  runReady: "Enlarge image",
  runNotReady: "Try this sample →",
  runWorking: "Upscaling…",
  cancel: "Cancel",
  cancelledNote: "Cancelled — nothing was kept.",
  privacyInline: "Runs on your device — nothing is uploaded.",

  // Tool: progress
  stageReading: "Reading your image…",
  stageSample: "Fetching the sample photo…",
  stageModel: "Loading the Real-ESRGAN model (about 5 MB, first time only)…",
  stageWebGPU: "GPU detected — upscaling with Real-ESRGAN on your graphics card…",
  stageWasm: "WebGPU is not available here — upscaling with Real-ESRGAN on your CPU…",
  stageResample: "Resampling with pica…",
  stageUpscaling: "Upscaling your image…",
  stageEncoding: "Finishing the file…",
  stageQueue: "Upscaling image {i} of {n}…",
  progressLabel: "Upscale progress",
  etaRemaining: "About {seconds}s remaining",

  // Tool: result
  loupeLabel: "Before and after comparison",
  labOriginal: "Before",
  labEnlarged: "After",
  labOriginalMeta: "Before · {w} × {h}",
  labEnlargedMeta: "After · {w} × {h}",
  compareHandle: "Compare",
  resultMeta: "Output {w} × {h} px · {size} {ext} · no watermark",
  downloadFree: "Download free",
  startOver: "Enlarge another image",

  // Tool: batch queue
  queueLabel: "Queue",
  queueItemMeta: "{inW} × {inH} → {outW} × {outH} · {size}",
  queueShow: "Show",
  errBatchCount: "Batch is limited to 10 images — extra files were skipped.",

  // Tool: errors — each honest, each beside the control that caused it
  errTooLarge: "This file is over 20 MB. Try a smaller copy of the same image.",
  errFormat: "That format is not supported. Use JPG, PNG or WebP.",
  errEmpty: "That file could not be read as an image. Try another file.",
  errMemory:
    "This enlargement outgrew your device's memory at {scale}. Try a lower target, or pick Fast Resample, which never needs model memory.",
  errModel:
    "The Real-ESRGAN model could not be loaded right now. Nothing was changed — check your connection and try again.",
  errGeneric: "The enlargement failed before a result existed. Nothing was changed — try again.",
  errSampleFetch:
    "The sample photo could not be loaded right now. Check your connection and try again.",
  errRetry: "Try again",

  // Contact form
  contactName: "Your name",
  contactEmail: "Your email",
  contactMessage: "Your message",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactOk: "Thanks — your message is in. We read everything and reply by email.",
  contactFail: "The message could not be sent just now. Try again, or write to hello@increaseimagesize.com.",

  // Pricing page (free-first launch: plans are listed, buying waits for the owner)
  billingMonthly: "Monthly",
  billingAnnual: "Annual",
  billingAnnualNote: "2 months free",
  billingPerMonth: "/month",
  billingPerYear: "/year",
  planFreeName: "Free",
  planFreePrice: "$0",
  planFreeNote: "Everything the browser lane does, free forever",
  planFreeBadge: "No account needed",
  planFreeCta: "Start upscaling",
  planFreeTermsYear: "Free forever. No account, no card.",
  planFreeTermsMonth: "Free forever. No account, no card.",
  planProName: "Pro",
  planProMonthly: "$15",
  planProAnnual: "$150",
  planProNote: "Cloud GPU lane for big files and better faces",
  planProCta: "Coming soon",
  planProTermsYear: "Then $150 a year. Cancel anytime.",
  planProTermsMonth: "Then $15 a month. Cancel anytime.",
  proList1: "120 cloud upscales a month",
  proList2: "Inputs up to 4000×4000 px",
  proList3: "Face enhancement on the cloud lane",
  proList4: "Priority queue for big batches",
  freeList1: "2×, 4×, 8× and 16× enlargement",
  freeList2: "Up to 20 MB per image",
  freeList3: "No watermark, ever",
  freeList4: "Nothing leaves your device",

  // Keys kept from the earlier string table (pricing page + tool scale steps)
  scale8x: "8x",
  scale16x: "16x",
  seePro: "Need 100MB uploads and face enhancement? See Pro",
  proCardKicker: "Pro",
  proCardLine: "Bigger uploads, face enhancement, a faster queue.",
  proCardCta: "Coming soon",
  proCardTerms: "Then $15 a month.",
  proCardAria: "About Pro",
  offerResultTitle: "Your result is ready — keep the free one, or let Pro do more",
  billingLabel: "Billing period",
  freeCta: "Open the upscaler",
  proPriceMonthly: "$15",
  proPriceAnnual: "$150",
  planPriceNoteMonthly: "a month",
  planPriceNoteAnnual: "a year",
  planProTermsMonthly: "Then $15 a month.",
  planProTermsAnnual: "Billed $150 yearly.",
  proCtaSoon: "Start Pro — coming soon",
} as const;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

// The translated block: same keys, other languages. Languages the site ships
// stay listed here; a missing key falls back to the primary string.
const translations: Record<string, Partial<UiStrings>> = {};

export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.selectedFile, { name: "cat.jpg" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
