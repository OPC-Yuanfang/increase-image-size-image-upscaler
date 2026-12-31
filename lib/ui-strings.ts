// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Header / footer chrome
  home: "Home",
  menuOpen: "Open menu",
  menuClose: "Close menu",

  // Tool: drop zone and file choice
  dropZoneLabel: "Drop an image here or choose a file",
  dropTitle: "Drop an image here",
  dropHint: "JPG, PNG or WebP · up to 5 MB",
  chooseImage: "Choose image",
  changeImage: "Choose another image",
  selectedFile: "Selected: {name}",
  removeImage: "Remove image",

  // Tool: scale chips and run
  enlargeBy: "Enlarge by",
  scale2x: "2x",
  scale4x: "4x",
  scale8x: "8x",
  chipLimit: "{scale} would give {w} × {h} px — more than this device holds. Using {max}, the largest that fits.",
  chipNoFit: "{scale} would give {w} × {h} px — more than this device holds. This image is too large to enlarge on this device.",
  readback: "{inW} × {inH} → {outW} × {outH} px",
  runReady: "Upscale this image",
  runNotReady: "Enlarge a sample photo",
  runWorking: "Upscaling…",
  privacyInline: "Runs on your device — nothing is uploaded.",

  // Tool: progress stages
  stageReading: "Reading your image…",
  stageSample: "Fetching the sample photo…",
  stageModel: "Loading the Real-ESRGAN model (about 5 MB, first time only)…",
  stageWebGPU: "GPU detected — upscaling with Real-ESRGAN on your graphics card…",
  stageWasm: "WebGPU is not available here — upscaling with Real-ESRGAN on your CPU…",
  stageUpscaling: "Upscaling your image…",
  stageEncoding: "Finishing the file…",
  progressLabel: "Upscale progress",
  etaRemaining: "About {seconds}s remaining",

  // Tool: result
  loupeLabel: "Before and after comparison",
  labOriginal: "Original · {w} × {h}",
  labEnlarged: "Enlarged · {w} × {h}",
  compareHandle: "Compare",
  resultMeta: "Output {w} × {h} px · {size}",
  // Both download formats are free on every tier (pricing contract 1.3:
  // watermark-free PNG and JPG download included in Free $0). Batch
  // upscaling and 8x stay paid.
  downloadFree: "Download PNG",
  downloadPng: "Download PNG",
  downloadJpg: "Download JPG",
  downloadPro: "Download",
  downloadProCta: "Download",
  batchProNote: "Batch upscaling is a Pro benefit — the free tool enlarges one image at a time.",
  seePro: "Need 8x, batch and ZIP? Go Pro",

  // Tool: result-moment offer (pricing contract 1.3: Pro is the entry offer,
  // no intro price — the free tier is the trial; Studio is the comparison)
  proCardKicker: "Pro",
  proCardLine: "Batch 10 images with one ZIP download, files to 25 MB, 8x.",
  proCardCta: "Go Pro — batch, ZIP & 8x",
  proCardTerms: "$9 a month · $90 a year ($7.50 a month, save 17% vs monthly) · cancel anytime",
  proCardAria: "About Pro",
  startOver: "Enlarge another image",

  // Tool: errors (honest states, each beside the control that caused it)
  errTooLarge: "This file is over {limit} MB. Make it smaller and try again.",
  errFormat: "That format is not supported. Use JPG, PNG or WebP.",
  errEmpty: "That file could not be read as an image. Try another file.",
  errMemory: "This enlargement outgrew your device's memory at {scale}. Try a lower multiplier, or a smaller original.",
  errModel: "The Real-ESRGAN model could not be loaded right now. Nothing was changed — check your connection and try again.",
  errGeneric: "The enlargement failed before a result existed. Nothing was changed — try again.",
  errSampleFetch: "The sample photo could not be loaded right now. Check your connection and try again.",
  errRetry: "Try again",

  // Paywall offers (offer copy comes from the pricing contract 1.3; these
  // are the frames: one card per moment, Pro as the entry offer, Studio as
  // the comparison beside it)
  offerResultTitle: "One image at a time on the free plan — Pro batches 10 and enlarges to 8x",
  offerLimitTitle: "This file is past the free plan's 5 MB limit",
  scaleLimitTitle: "8x enlargement is part of Pro",
  batchLimitTitle: "Batch upscaling starts at Pro",
  // Contact form
  contactEmail: "Your email (for the reply)",
  contactMessage: "Your message",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactOk: "Your message was sent. The owner reads every message and replies by email.",
  contactFail: "The message could not be sent. Try again, or write to the owner later.",

  // Pricing page: billing toggle and plan cards
  billingLabel: "Billing period",
  billingMonthly: "Monthly",
  billingAnnual: "Annual",
  planFreeName: "Free",
  planFreeNote: "forever",
  freeCta: "Open the upscaler",
  freeList1: "2x and 4x enlargement in your browser",
  freeList2: "No watermark",
  freeList3: "Download PNG or JPG, no sign-up",
  freeList4: "As many single images as you need — files up to 5 MB",
  planProName: "Pro",
  proPriceMonthly: "$9",
  proPriceAnnual: "$7.50",
  planPriceNoteMonthly: "a month",
  planPriceNoteAnnual: "a month, billed $90 a year",
  planProTermsMonthly: "Billed $9 a month · cancel anytime.",
  planProTermsAnnual: "Save 17% vs monthly — billed $90 yearly.",
  proList1: "Upscale up to 8x",
  proList2: "Batch up to 10 images, download one ZIP",
  proList3: "Priority in your device's processing queue",
  proList4: "Files up to 25 MB",
  proList5: "Everything in the free tier — 2x/4x and free downloads",
  proCta: "Get Pro — $9/month",
  proCtaAnnual: "Get Pro yearly — $7.50/month, billed $90",
  // The refund/cancel line sits beside the offer itself (owner request
  // orq_r10fsph05y), with the same terms the refund policy page states.
  planProGuarantee: "Cancel anytime. Refund within 14 days if the allowance is unused.",

  // Trust beside the offer (conv-2026-12-12-trust-marks): the checkout
  // methods the hosted payment page actually takes, the plan's honest terms
  // and the refund/question line the refund policy states. No counts, no
  // reviews, no timers.
  payMarks: "Card · Apple Pay · Google Pay · Link",
  payTerms: "Cancel anytime",
  payRefund: "Refund within 14 days if the allowance is unused — questions through the contact form",

  // 8x is the paid gate (pricing contract 1.3): the free tier enlarges 2x/4x
  // without a monthly count; picking 8x without a plan offers Pro there.
  scale8ProTag: "Pro",
  scale8ProNote: "8x is part of Pro — the free tier enlarges to 4x, as many images as you need.",
  sizeWorkaround: "Still free: make a copy under 5 MB and enlarge it at 2x or 4x, no account needed.",
  sizeCopyNote: "Your original is {orig} MB — over the free tier's {limit} MB — so this free run enlarges a browser-compressed copy of it ({copy} MB). Pro takes originals up to 25 MB.",
  batchWorkaround: "Keep it free: enlarge one image at a time — the free tier has no daily cap.",
  planBadge: "{plan} · batch {n} images per run",

  // Studio (the second paid tier in the pricing contract): its own price,
  // terms and list, shown on the pricing page beside Pro.
  planStudioName: "Studio",
  studioPriceMonthly: "$19.90",
  studioPriceAnnual: "$16.58",
  planStudioTermsMonthly: "Billed $19.90 a month · cancel anytime.",
  planStudioTermsAnnual: "Save 17% vs monthly — billed $199 yearly.",
  studioList1: "Batch up to 40 images per run",
  studioList2: "Top priority in the processing queue",
  studioList3: "Files up to 100 MB",
  studioList4: "Email support",
  studioList5: "Everything in Pro — 8x, ZIP and free downloads",
  studioCta: "Get Studio — $19.90/month",
  studioCtaAnnual: "Get Studio yearly — $16.58/month, billed $199",
  studioCompare: "Studio $19.90/mo — 40 per batch, files to 100 MB, email support",
  planNameFree: "Free",
  planNamePro: "Pro",

  // Pricing page: guest-purchase recovery. A guest checkout grants the plan
  // to the checkout's customer email; signing in with that email claims it.
  recoverTitle: "Bought without an account?",
  recoverHint: "Your plan lives on the email you paid with. Enter it here to find it — signing in with that same email moves it onto your account.",
  recoverPlaceholder: "The email you paid with",
  recoverCta: "Find my plan",
  recoverChecking: "Checking…",
  recoverFound: "Found it: your {tier} plan runs until {date}.",
  recoverSignIn: "Sign in with Google to claim it",
  recoverNotFound: "No purchase is recorded for this email yet. If you have just paid, wait a minute and try again.",
  recoverFail: "The lookup could not run just now. Try again.",

  // Tool: the skippable use-case question beside the progress bar (prd.md 77,
  // 165). The answer rides to /api/_site/events as use_selected { use_case };
  // skipping reports nothing. At most 8 options.
  useCaseLabel: "What is this image for?",
  useCaseOldPhoto: "Old photo",
  useCaseProduct: "Product photo",
  useCaseSocial: "Social post",
  useCasePrint: "Print",
  useCaseArtwork: "Artwork",
  useCaseText: "Text or scan",
  useCaseOther: "Something else",
  useCaseSkip: "Skip",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word. A key left out shows the
 * primary text. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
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
