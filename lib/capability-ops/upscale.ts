import {
  formatBytes,
  paramList,
  paramNumber,
  type CapabilityResult,
  type CapabilityRunContext,
  type CapabilityValue,
  type RunnerProgress,
} from "../capability-runtime";

// The browser-upscale operation: decode the visitor's JPG/PNG/WebP, enlarge it
// 2x / 4x / 8x / 16x with progressive high-quality resampling, rebuild edge contrast
// with a luminance unsharp mask, and encode a lossless PNG. Everything runs in
// this tab: nothing is uploaded. A job that would outgrow the device's memory
// is refused honestly at the size check, never downscaled silently.

export type ProgressFn = RunnerProgress;

const yieldFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** The canvas ceiling is measured, not assumed: some engines "allocate" a huge
 * canvas that cannot actually hold pixels (WebKit clamps it silently instead
 * of throwing), so every candidate output size is proven addressable — fill
 * it, read the bottom row back, the same access shape the job itself uses —
 * before the tool promises that multiplier. The probe only ever allocates a
 * size the job would have allocated at that multiplier, so it adds no memory
 * risk; results are cached per size and the ceiling only ever shrinks. The
 * static constants name Chromium's measured hardware ceiling (PRD f3: about
 * 16k px a side) and are the starting point and the SSR answer. */
export const MAX_OUTPUT_SIDE = 16_384;
export const MAX_OUTPUT_PIXELS = MAX_OUTPUT_SIDE * MAX_OUTPUT_SIDE;

let ceilingSide = MAX_OUTPUT_SIDE;
let ceilingPixels = MAX_OUTPUT_PIXELS;
const probed = new Map<string, boolean>();

/** Can this device really hold a w × h canvas — allocation, raster, readback? */
function canvasHolds(w: number, h: number): boolean {
  if (typeof document === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.fillStyle = "#123456";
    ctx.fillRect(0, 0, w, h);
    const row = ctx.getImageData(0, h - 1, w, 1).data;
    const holds = Boolean(
      row &&
        row.length >= w * 4 &&
        row[0] === 0x12 &&
        row[2] === 0x56 &&
        row[(w - 1) * 4] === 0x12 &&
        row[(w - 1) * 4 + 2] === 0x56,
    );
    canvas.width = 0;
    canvas.height = 0;
    return holds;
  } catch {
    return false;
  }
}

/** Does an enlargement of w × h by `scale` fit this device's canvas ceiling? */
export function outputFits(scale: number, w: number, h: number): boolean {
  const outW = w * scale;
  const outH = h * scale;
  return outW <= ceilingSide && outH <= ceilingSide && outW * outH <= ceilingPixels;
}

/** Called the moment an image is picked, before any multiplier is promised:
 * prove each output size this image could produce and the ceiling allows is
 * really addressable on this device — smallest first, and stop at the first
 * size that fails, shrinking the ceiling below it (PRD s2: a multiplier that
 * cannot run is never offered; P17: the promise never out-runs the device).
 * Ascending matters: a failed huge allocation can leave an engine unable to
 * hold even sizes it supports — on WebKit, a 16000 × 12000 attempt made the
 * very next 8000 × 6000 probe read back blank, though a fresh page holds that
 * size and a real 2x job succeeds. Probed small-to-large, nothing is tested
 * after a failure, so every probe sees the device the job itself will see. */
export function measureDeviceCeiling(w: number, h: number, scales: readonly number[]): void {
  if (typeof document === "undefined") return;
  const ordered = [...scales].sort((a, b) => a - b);
  for (const scale of ordered) {
    const outW = w * scale;
    const outH = h * scale;
    if (outW > ceilingSide || outH > ceilingSide || outW * outH > ceilingPixels) continue;
    const key = `${outW}x${outH}`;
    const known = probed.get(key);
    const holds = known === undefined ? canvasHolds(outW, outH) : known;
    if (known === undefined) probed.set(key, holds);
    if (!holds) {
      ceilingSide = Math.min(ceilingSide, outW - 1);
      ceilingPixels = Math.min(ceilingPixels, outW * outH - 1);
      return;
    }
  }
}

/** The largest multiplier in `scales` whose output fits, or 0 when none does. */
export function bestScale(w: number, h: number, scales: readonly number[]): number {
  let best = 0;
  for (const scale of scales) if (outputFits(scale, w, h) && scale > best) best = scale;
  return best;
}

const SHARPEN_AMOUNT = 0.55;

function sharpenStrip(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
  y0: number,
  y1: number,
  srcOffset: number,
): void {
  for (let y = y0; y < y1; y += 1) {
    const yUp = y > 0 ? y - 1 : 0;
    const yDown = y < height - 1 ? y + 1 : height - 1;
    const srcRow = (y - srcOffset) * width;
    const srcRowUp = (yUp - srcOffset) * width;
    const srcRowDown = (yDown - srcOffset) * width;
    const dstRow = (y - y0) * width;
    for (let x = 0; x < width; x += 1) {
      const xLeft = x > 0 ? x - 1 : 0;
      const xRight = x < width - 1 ? x + 1 : width - 1;
      const i = (dstRow + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        const here = src[(srcRow + x) * 4 + c];
        // 3×3 gaussian blur (separable 1-2-1 in both directions), then
        // sharpened = original + amount × (original − blurred).
        const blur =
          (src[(srcRowUp + xLeft) * 4 + c] + 2 * src[(srcRowUp + x) * 4 + c] + src[(srcRowUp + xRight) * 4 + c] +
            2 * src[(srcRow + xLeft) * 4 + c] + 4 * here + 2 * src[(srcRow + xRight) * 4 + c] +
            src[(srcRowDown + xLeft) * 4 + c] + 2 * src[(srcRowDown + x) * 4 + c] + src[(srcRowDown + xRight) * 4 + c]) / 16;
        dst[i + c] = here + SHARPEN_AMOUNT * (here - blur);
      }
      dst[i + 3] = src[(srcRow + x) * 4 + 3];
    }
  }
}

export async function run(
  values: Record<string, CapabilityValue>,
  context: CapabilityRunContext,
  onProgress?: ProgressFn,
): Promise<CapabilityResult> {
  const file = Object.values(values).find((value): value is File => value instanceof File);
  if (!file) return { status: "empty", message: "Choose an image first." };

  const maxBytes = paramNumber(context.params, "maxInputBytes", 20 * 1024 * 1024);
  const accept = paramList(context.params, "acceptMimeTypes");

  if (file.size > maxBytes) {
    return {
      status: "error",
      message: `This file is over ${formatBytes(maxBytes)}.`,
      detail: "oversize",
    };
  }
  // Same gate as the tool's pick(): the decoder is the arbiter, MIME aliases
  // like "image/jpg" and any image/* type pass, clearly non-image types are
  // refused here too (defense in depth behind the UI gate).
  if (accept.length && file.type && !file.type.toLowerCase().startsWith("image/")) {
    return {
      status: "error",
      message: "That format is not supported. Use JPG, PNG or WebP.",
      detail: "format",
    };
  }

  onProgress?.(0.04, "reading");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return {
      status: "error",
      message: "That file could not be read as an image. Try another file.",
      detail: "decode",
    };
  }

  try {
    const inW = bitmap.width;
    const inH = bitmap.height;
    const rawScale = Number(values.scale);
    const scale = rawScale === 2 || rawScale === 4 || rawScale === 8 || rawScale === 16 ? rawScale : 2;
    const outW = inW * scale;
    const outH = inH * scale;
    if (!outputFits(scale, inW, inH)) {
      bitmap.close();
      return {
        status: "error",
        message: `This enlargement is larger than this device can hold at ${scale}×. Try a lower multiplier.`,
        detail: "memory",
      };
    }

    // The source at 1:1, so the upscaler works from real pixels only.
    const source = document.createElement("canvas");
    source.width = inW;
    source.height = inH;
    const sourceCtx = source.getContext("2d");
    if (!sourceCtx) throw new Error("canvas_unavailable");
    sourceCtx.drawImage(bitmap, 0, 0);
    bitmap.close();

    // Progressive doubling: each 2× step re-samples from real pixels of the
    // step before, which keeps edges far cleaner than one giant draw.
    let current = source;
    const doublings = Math.round(Math.log2(scale));
    for (let step = 1; step <= doublings; step += 1) {
      onProgress?.(0.1 + (step / doublings) * 0.55, "upscaling");
      await yieldFrame();
      const bigger = document.createElement("canvas");
      bigger.width = current.width * 2;
      bigger.height = current.height * 2;
      const biggerCtx = bigger.getContext("2d");
      if (!biggerCtx) throw new Error("canvas_unavailable");
      biggerCtx.imageSmoothingEnabled = true;
      biggerCtx.imageSmoothingQuality = "high";
      biggerCtx.drawImage(current, 0, 0, bigger.width, bigger.height);
      current = bigger;
    }

    // Strips are read, sharpened and written one at a time with a single
    // overlap row, so memory stays a few rows wide however large the output is
    // (PRD f3: chunked processing to control memory).
    const ctx = current.getContext("2d");
    if (!ctx) throw new Error("canvas_unavailable");
    onProgress?.(0.7, "sharpening");
    await yieldFrame();
    const stripRows = Math.max(64, Math.ceil(outH / 20));
    for (let y0 = 0; y0 < outH; y0 += stripRows) {
      const y1 = Math.min(outH, y0 + stripRows);
      const readY = Math.max(0, y0 - 1);
      const readEnd = Math.min(outH, y1 + 1);
      const original = ctx.getImageData(0, readY, outW, readEnd - readY);
      const sharpened = ctx.createImageData(outW, y1 - y0);
      sharpenStrip(original.data, sharpened.data, outW, outH, y0, y1, readY);
      ctx.putImageData(sharpened, 0, y0);
      onProgress?.(0.7 + (y0 / outH) * 0.2, "sharpening");
      await yieldFrame();
    }

    onProgress?.(0.92, "encoding");
    await yieldFrame();
    const blob = await new Promise<Blob | null>((resolve) => ctx.canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("encode_failed");

    const stem = file.name.replace(/\.[^.]+$/, "") || "image";
    return {
      status: "success",
      diagnostics: [
        { label: "Input", value: `${inW} × ${inH} px · ${formatBytes(file.size)}` },
        { label: "Output", value: `${outW} × ${outH} px · ${scale}× · PNG` },
        { label: "File size", value: formatBytes(blob.size) },
      ],
      file: {
        url: URL.createObjectURL(blob),
        name: `${stem}-upscaled.png`,
        bytes: blob.size,
        mimeType: "image/png",
      },
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    if (reason === "memory") {
      return {
        status: "error",
        message: "This enlargement is larger than this device can hold. Try a lower multiplier.",
        detail: "memory",
      };
    }
    return {
      status: "error",
      message: "The enlargement failed before a result existed. Nothing was changed — try again.",
      detail: reason,
    };
  }
}
