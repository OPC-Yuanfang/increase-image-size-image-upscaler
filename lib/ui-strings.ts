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
  dropHint: "JPG, PNG or WebP · up to 20MB",
  chooseImage: "Choose image",
  changeImage: "Choose another image",
  selectedFile: "Selected: {name}",
  removeImage: "Remove image",

  // Tool: scale chips and run
  enlargeBy: "Enlarge by",
  scale2x: "2x",
  scale4x: "4x",
  scale8x: "8x",
  scale16x: "16x",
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
  resultMeta: "Output {w} × {h} px · {size} PNG · no watermark",
  downloadFree: "Download free",
  // Download and batch are Pro benefits (owner request orq_r1n47kczk7): the
  // free tool shows the result; the download control leads with the entry
  // price the pricing page sells, never a bare price.
  downloadPro: "Download result",
  downloadProCta: "Get Pro to download — $7 first month, then $15/month",
  batchProNote: "Batch upscaling is a Pro benefit — the free tool enlarges one image at a time.",
  seePro: "Need 100MB uploads and face enhancement? See Pro",

  // Tool: result-moment Pro card (free-first launch: it links to /pricing/,
  // never to checkout — checkout marks come back when payments connect)
  proCardKicker: "Pro",
  proCardLine: "Bigger uploads, face enhancement, a faster queue.",
  proCardCta: "Try Pro — first month $7",
  proCardTerms: "Then $15 a month.",
  proCardAria: "About Pro",
  startOver: "Enlarge another image",

  // Tool: errors (honest states, each beside the control that caused it)
  errTooLarge: "This file is over 20MB. Pro accepts uploads up to 100MB.",
  errFormat: "That format is not supported. Use JPG, PNG or WebP.",
  errEmpty: "That file could not be read as an image. Try another file.",
  errMemory: "This enlargement outgrew your device's memory at {scale}. Try a lower multiplier, or take this job to Pro's cloud, which handles big originals up to 4000×4000 px.",
  errModel: "The Real-ESRGAN model could not be loaded right now. Nothing was changed — check your connection and try again.",
  errGeneric: "The enlargement failed before a result existed. Nothing was changed — try again.",
  errSampleFetch: "The sample photo could not be loaded right now. Check your connection and try again.",
  errRetry: "Try again",

  // Paywall offers (offer copy comes from the pricing contract; these are the frames)
  offerResultTitle: "Your result is ready — compare it here, or let Pro save it",
  offerWaitTitle: "Big enlargement? Pro's cloud finishes this in about a minute",
  offerLimitTitle: "This file is past the free upload limit",
  freeSecondsLabel: "On your device",
  paidSecondsLabel: "On Pro's cloud",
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
  freeList1: "2x, 4x and 8x enlargement in your browser",
  freeList2: "No watermark",
  freeList3: "Before-and-after comparison on the page",
  freeList4: "No sign-up, no monthly count",
  planProName: "Pro",
  proPriceMonthly: "$7",
  proPriceAnnual: "$13.25",
  planPriceNoteMonthly: "first month",
  planPriceNoteAnnual: "a month",
  planProTermsMonthly: "Then $15 a month.",
  planProTermsAnnual: "Save 12% — billed $159 yearly.",
  proList1: "Cloud lane for big files and better faces",
  proList2: "Face enhancement included",
  proList3: "Priority queue",
  // Downloads and batch are Pro benefits (owner request orq_r1n47kczk7).
  proList4: "Download your results",
  proList5: "Batch upscaling included",
  proCta: "Get Pro — $7 first month, then $15/month",
  proCtaAnnual: "Get Pro annual — $13.25/month, billed $159 yearly",
  // The refund/cancel line sits beside the offer itself (owner request
  // orq_r10fsph05y), with the same terms the refund policy page states.
  planProGuarantee: "Cancel anytime. Refund within 14 days if the allowance is unused.",

  // Trust beside the offer (conv-2026-12-12-trust-marks): the checkout
  // methods the hosted payment page actually takes, the plan's honest terms
  // and the refund/question line the refund policy states. No counts, no
  // reviews, no timers.
  payMarks: "Card · Apple Pay · Google Pay · Link",
  payTerms: "Then $15 a month · cancel anytime",
  payRefund: "Refund within 14 days if the allowance is unused — questions through the contact form",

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
