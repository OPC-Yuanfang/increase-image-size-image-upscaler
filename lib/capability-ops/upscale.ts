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
// 2x / 4x / 8x with progressive high-quality resampling, rebuild edge contrast
// with a luminance unsharp mask, and encode a lossless PNG. Everything runs in
// this tab: nothing is uploaded. A job that would outgrow the device's memory
// is refused honestly at the size check, never downscaled silently.

export type ProgressFn = RunnerProgress;

const yieldFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** A final image bigger than this (about 320MB of RGBA) is refused with an
 * honest out-of-memory message instead of freezing or crashing the tab. */
const MAX_OUTPUT_PIXELS = 80_000_000;

const SHARPEN_AMOUNT = 0.55;

function sharpenStrip(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
  y0: number,
  y1: number,
): void {
  for (let y = y0; y < y1; y += 1) {
    const yUp = y > 0 ? y - 1 : 0;
    const yDown = y < height - 1 ? y + 1 : height - 1;
    for (let x = 0; x < width; x += 1) {
      const xLeft = x > 0 ? x - 1 : 0;
      const xRight = x < width - 1 ? x + 1 : width - 1;
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        const here = src[i + c];
        // 3×3 gaussian blur (separable 1-2-1 in both directions), then
        // sharpened = original + amount × (original − blurred).
        const blur =
          (src[(yUp * width + xLeft) * 4 + c] + 2 * src[(yUp * width + x) * 4 + c] + src[(yUp * width + xRight) * 4 + c] +
            2 * src[(y * width + xLeft) * 4 + c] + 4 * here + 2 * src[(y * width + xRight) * 4 + c] +
            src[(yDown * width + xLeft) * 4 + c] + 2 * src[(yDown * width + x) * 4 + c] + src[(yDown * width + xRight) * 4 + c]) / 16;
        dst[i + c] = here + SHARPEN_AMOUNT * (here - blur);
      }
      dst[i + 3] = src[i + 3];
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
  if (accept.length && file.type && !accept.includes(file.type)) {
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
    const scale = rawScale === 4 || rawScale === 8 ? rawScale : 2;
    const outW = inW * scale;
    const outH = inH * scale;
    if (outW * outH > MAX_OUTPUT_PIXELS) {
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

    // Rebuild edge contrast with an unsharp mask, in strips so the tab stays
    // responsive and progress is honest.
    const ctx = current.getContext("2d");
    if (!ctx) throw new Error("canvas_unavailable");
    onProgress?.(0.7, "sharpening");
    await yieldFrame();
    const original = ctx.getImageData(0, 0, outW, outH);
    const sharpened = ctx.createImageData(outW, outH);
    const stripRows = Math.max(64, Math.ceil(outH / 20));
    for (let y0 = 0; y0 < outH; y0 += stripRows) {
      sharpenStrip(original.data, sharpened.data, outW, outH, y0, Math.min(outH, y0 + stripRows));
      onProgress?.(0.7 + (y0 / outH) * 0.2, "sharpening");
      await yieldFrame();
    }
    ctx.putImageData(sharpened, 0, 0);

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
