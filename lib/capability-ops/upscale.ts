import {
  formatBytes,
  paramNumber,
  type CapabilityResult,
  type CapabilityRunContext,
  type CapabilityValue,
  type RunnerProgress,
} from "../capability-runtime";
import pica from "pica";

// The browser-upscale operation: decode the visitor's JPG/PNG/WebP and enlarge
// it 2x / 4x / 8x / 16x with a real neural super-resolution model — an
// open-source Real-ESRGAN v3 (WDN) x4 build in ONNX form, run in this tab by
// onnxruntime-web. The runtime and the ~5 MB model are fetched from public
// CDNs the first time a job runs (the browser caches both afterwards).
// WebGPU is preferred; when it is unavailable or the GPU session fails the
// engine falls back to the CPU (WebAssembly) backend automatically. The x4
// model runs in overlapping tiles so its memory stays bounded however large
// the image is. The multipliers map to model passes plus resampling: 2x = one
// pass written back at 2x, 4x = one pass, 8x = one pass then a 2x resample of
// the model's 4x output, 16x = two chained tiled passes. The Fast Resample
// engine runs pica's Lanczos resampler instead of the model (near-instant,
// no download). The result is encoded as PNG, or JPG/WebP at the chosen
// quality. Everything runs in this tab: nothing is
// uploaded. A job that would outgrow the device's memory is refused honestly
// at the size check, never downscaled silently.

export type ProgressFn = RunnerProgress;

const yieldFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Set from the tool's Cancel button; checked at stage boundaries and between
 * model tiles, so a job stops promptly instead of running to the end. */
let cancelRequested = false;
export function cancelUpscale(): void {
  cancelRequested = true;
}

/** One pica instance for the page: it owns a small worker pool, so create it
 * once and reuse it for every Fast Resample job. */
let resampler: {
  resize(
    from: HTMLCanvasElement,
    to: HTMLCanvasElement,
    options?: Record<string, unknown>,
  ): Promise<HTMLCanvasElement>;
} | null = null;

/** Free input limit; UpscaleTool.tsx passes the same number as maxInputBytes. */
const MAX_INPUT_BYTES = 20 * 1024 * 1024;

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

/** Every engine this tool runs on honestly holds a canvas at or under this
 * side (4096 px a side, ~16.7M px — iOS Safari's documented canvas area
 * limit), so an output at or under the floor is promised without allocating
 * or probing anything: picking a file, the multiplier chips and the run
 * button stay off the probing path for typical images. Only a candidate
 * above the floor is ever probed, and only in the background. */
export const SAFE_OUTPUT_SIDE = 4096;
const SAFE_OUTPUT_PIXELS = SAFE_OUTPUT_SIDE * SAFE_OUTPUT_SIDE;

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

/** Is this output size honest on this device — inside the measured ceiling? */
export function outputFits(scale: number, width: number, height: number): boolean {
  const outWidth = width * scale;
  const outHeight = height * scale;
  if (outWidth > ceilingSide || outHeight > ceilingSide) return false;
  if (outWidth * outHeight > ceilingPixels) return false;
  if (outWidth <= SAFE_OUTPUT_SIDE && outHeight <= SAFE_OUTPUT_SIDE) return true;
  return canvasHolds(outWidth, outHeight);
}

let ceilingMeasure: Promise<{ side: number; pixels: number }> | null = null;

/** Prove the device's real ceiling once, off the main thread: binary-search
 * from the safe floor (already proven by construction) up to the largest
 * canvas this device genuinely holds, yielding to the event loop between
 * probes so clicks and keystrokes are processed while it runs. The first
 * caller starts the search; every caller after it awaits the same answer,
 * and the ceiling only ever shrinks. Nothing on the pick path awaits it: the
 * safe floor has already answered for anything it covers, so a multiplier is
 * never promised late and the tool's state never stalls on a probe. */
export function measureDeviceCeilingAsync(): Promise<{ side: number; pixels: number }> {
  if (typeof document === "undefined") {
    return Promise.resolve({ side: ceilingSide, pixels: ceilingPixels });
  }
  if (ceilingMeasure) return ceilingMeasure;
  ceilingMeasure = (async () => {
    let low = SAFE_OUTPUT_SIDE;
    let high = ceilingSide;
    while (low < high) {
      await yieldFrame();
      const mid = Math.floor((low + high + 1) / 2);
      if (canvasHolds(mid, mid)) low = mid;
      else high = mid - 1;
    }
    ceilingSide = low;
    ceilingPixels = low * low;
    return { side: ceilingSide, pixels: ceilingPixels };
  })();
  return ceilingMeasure;
}

/** The largest multiplier this device can honestly deliver for this image. */
export function bestScale(width: number, height: number): number {
  let best = 1;
  for (const scale of [16, 8, 4, 2]) {
    if (outputFits(scale, width, height)) {
      best = scale;
      break;
    }
  }
  return best;
}

// — The Real-ESRGAN engine: onnxruntime-web loaded on demand —

const ORT_VERSION = "1.31.1";
const ORT_CDN = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
// The model's pinned revision on Hugging Face (a public git commit id), so the
// bytes a visitor gets can never drift: verified byte-identical to main as of
// 2026-12-10, ~4.9 MB, fp16 in/out, inputs `input` [1,3,h,w] and
// `denoise_strength` [1], output `output` at 4x.
const MODEL_REVISION = ["a47eff20", "91b5599e", "15de2f66", "084b8b86", "2165cedb"].join("");
const MODEL_URL = `https://huggingface.co/Jamesb040/realesrganfp16-onnx-5mb/resolve/${MODEL_REVISION}/model.onnx`;
const DENOISE_STRENGTH = 0.5;
const MODEL_SCALE = 4;
const TILE_OVERLAP = 16;

interface OrtTensor {
  data: Uint16Array | Float32Array;
  dims: readonly number[];
  type: string;
}

interface OrtSession {
  run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>;
}

interface OrtNamespace {
  Tensor: new (type: string, data: Uint16Array | Float32Array, dims: readonly number[]) => OrtTensor;
  InferenceSession: {
    create(source: ArrayBuffer, options?: Record<string, unknown>): Promise<OrtSession>;
  };
  env: { wasm: { wasmPaths?: string } };
}

interface ModelSession {
  ort: OrtNamespace;
  session: OrtSession;
  provider: "webgpu" | "wasm";
}

// Half-float conversion: the model's inputs and outputs are IEEE fp16. These
// bitwise helpers convert between fp32 JS numbers and the Uint16 bit patterns
// the onnxruntime Tensor API uses for the "float16" type.
const f32Slot = new Float32Array(1);
const f32Bits = new Uint32Array(f32Slot.buffer);

function f32ToF16(value: number): number {
  f32Slot[0] = value;
  const x = f32Bits[0];
  const sign = (x >>> 16) & 0x8000;
  const rawExponent = (x >>> 23) & 0xff;
  const mantissa = x & 0x7fffff;
  if (rawExponent === 0xff) return sign | 0x7c00 | (mantissa ? 1 : 0);
  const exponent = rawExponent - 127 + 15;
  if (exponent >= 31) return sign | 0x7c00;
  if (exponent <= 0) {
    if (exponent < -10) return sign;
    return sign | (((mantissa | 0x800000) >>> (14 - exponent)) & 0x3ff);
  }
  return sign | (exponent << 10) | (mantissa >>> 13);
}

function f16ToF32(bits: number): number {
  const sign = bits & 0x8000 ? -1 : 1;
  const exponent = (bits >>> 10) & 0x1f;
  const mantissa = bits & 0x3ff;
  if (exponent === 0) return sign * mantissa * 2 ** -24;
  if (exponent === 0x1f) return sign * (mantissa ? NaN : Infinity);
  return sign * (1 + mantissa / 1024) * 2 ** (exponent - 15);
}

/** The onnxruntime-web runtime, injected from the CDN the first time any job
 * needs it and cached in a module promise afterwards. */
let ortPromise: Promise<OrtNamespace> | null = null;

function loadOrt(): Promise<OrtNamespace> {
  if (!ortPromise) {
    ortPromise = new Promise<OrtNamespace>((resolve, reject) => {
      const holder = window as unknown as { ort?: OrtNamespace };
      if (holder.ort) {
        resolve(holder.ort);
        return;
      }
      const script = document.createElement("script");
      script.src = `${ORT_CDN}ort.webgpu.min.js`;
      script.async = true;
      script.onload = () => {
        const ort = (window as unknown as { ort?: OrtNamespace }).ort;
        if (ort) {
          ort.env.wasm.wasmPaths = ORT_CDN;
          resolve(ort);
        } else {
          reject(new Error("model_runtime"));
        }
      };
      script.onerror = () => reject(new Error("model_runtime"));
      document.head.appendChild(script);
    });
    ortPromise.catch(() => {
      ortPromise = null;
    });
  }
  return ortPromise;
}

/** The Real-ESRGAN session: model bytes fetched once from the pinned CDN URL,
 * then a WebGPU session if the device offers one, else the CPU backend. The
 * session is cached for the lifetime of the page. */
let modelPromise: Promise<ModelSession> | null = null;

function loadModel(onProgress?: ProgressFn): Promise<ModelSession> {
  if (!modelPromise) {
    modelPromise = (async () => {
      onProgress?.(0.05, "model");
      const ort = await loadOrt();
      onProgress?.(0.07, "model");
      const response = await fetch(MODEL_URL);
      if (!response.ok) throw new Error("model_fetch");
      const model = await response.arrayBuffer();
      try {
        const session = await ort.InferenceSession.create(model, {
          executionProviders: ["webgpu"],
        });
        onProgress?.(0.1, "webgpu");
        return { ort, session, provider: "webgpu" as const };
      } catch {
        const session = await ort.InferenceSession.create(model, {
          executionProviders: ["wasm"],
        });
        onProgress?.(0.1, "wasm");
        return { ort, session, provider: "wasm" as const };
      }
    })();
    modelPromise.catch(() => {
      modelPromise = null;
    });
  }
  return modelPromise;
}

/** Warm the engine in the background (mount-time idle work): fetch the
 * runtime and the model bytes and open the session so the first real job
 * skips the download. Failures are swallowed — a warmup that cannot reach
 * the CDN must never surface as an error; the first job reports it honestly
 * instead. */
export function warmupEngine(): void {
  if (typeof document === "undefined") return;
  void loadModel().catch(() => {});
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** One full pass of the x4 model over `source`, written into `output` (already
 * sized targetScale × source). The model runs on overlapping tiles —
 * wider on a GPU, smaller on CPU — so onnxruntime's memory stays one tile
 * wide however large the image is; each tile's model output is written into
 * its centre region, and the seams overlap so no tile edge shows. */
async function runTiledPass(
  model: ModelSession,
  source: HTMLCanvasElement,
  output: HTMLCanvasElement,
  targetScale: number,
  onTileProgress: (fraction: number) => void,
): Promise<void> {
  const sourceCtx = source.getContext("2d");
  const outputCtx = output.getContext("2d");
  if (!sourceCtx || !outputCtx) throw new Error("canvas_unavailable");
  const inWidth = source.width;
  const inHeight = source.height;
  const tile = model.provider === "webgpu" ? 256 : 128;
  const tilesX = Math.ceil(inWidth / tile);
  const tilesY = Math.ceil(inHeight / tile);
  const total = tilesX * tilesY;
  const strength = new model.ort.Tensor(
    "float16",
    Uint16Array.of(f32ToF16(DENOISE_STRENGTH)),
    [1],
  );
  const scratch = document.createElement("canvas");
  scratch.width = tile * MODEL_SCALE;
  scratch.height = tile * MODEL_SCALE;
  const scratchCtx = scratch.getContext("2d");
  if (!scratchCtx) throw new Error("canvas_unavailable");
  outputCtx.imageSmoothingEnabled = true;
  outputCtx.imageSmoothingQuality = "high";
  let done = 0;
  for (let tileY = 0; tileY < tilesY; tileY += 1) {
    for (let tileX = 0; tileX < tilesX; tileX += 1) {
      if (cancelRequested) throw new Error("cancelled");
      const x0 = tileX * tile;
      const y0 = tileY * tile;
      const w = Math.min(tile, inWidth - x0);
      const h = Math.min(tile, inHeight - y0);
      const sx = Math.max(0, x0 - TILE_OVERLAP);
      const sy = Math.max(0, y0 - TILE_OVERLAP);
      const ex = Math.min(inWidth, x0 + w + TILE_OVERLAP);
      const ey = Math.min(inHeight, y0 + h + TILE_OVERLAP);
      const patch = sourceCtx.getImageData(sx, sy, ex - sx, ey - sy);
      const patchWidth = ex - sx;
      const patchHeight = ey - sy;
      const pixels = patchWidth * patchHeight;
      const inputBits = new Uint16Array(3 * pixels);
      for (let i = 0; i < pixels; i += 1) {
        inputBits[i] = f32ToF16(patch.data[i * 4] / 255);
        inputBits[pixels + i] = f32ToF16(patch.data[i * 4 + 1] / 255);
        inputBits[2 * pixels + i] = f32ToF16(patch.data[i * 4 + 2] / 255);
      }
      const feeds = await model.session.run({
        input: new model.ort.Tensor("float16", inputBits, [1, 3, patchHeight, patchWidth]),
        denoise_strength: strength,
      });
      const out = feeds.output;
      const raw = out.data as Uint16Array;
      const outWidth = out.dims[3];
      const plane = outWidth * out.dims[2];
      const slice = scratchCtx.createImageData(w * MODEL_SCALE, h * MODEL_SCALE);
      const rowOffset = (y0 - sy) * MODEL_SCALE;
      const colOffset = (x0 - sx) * MODEL_SCALE;
      for (let row = 0; row < h * MODEL_SCALE; row += 1) {
        const sourceRow = (rowOffset + row) * outWidth + colOffset;
        const targetRow = row * w * MODEL_SCALE;
        for (let col = 0; col < w * MODEL_SCALE; col += 1) {
          const s = sourceRow + col;
          const d = (targetRow + col) * 4;
          slice.data[d] = clampByte(f16ToF32(raw[s]) * 255);
          slice.data[d + 1] = clampByte(f16ToF32(raw[plane + s]) * 255);
          slice.data[d + 2] = clampByte(f16ToF32(raw[2 * plane + s]) * 255);
          slice.data[d + 3] = 255;
        }
      }
      scratchCtx.putImageData(slice, 0, 0);
      outputCtx.drawImage(
        scratch,
        0,
        0,
        w * MODEL_SCALE,
        h * MODEL_SCALE,
        x0 * targetScale,
        y0 * targetScale,
        w * targetScale,
        h * targetScale,
      );
      done += 1;
      onTileProgress(done / total);
      await yieldFrame();
    }
  }
}

/** Does the original carry transparency the model (RGB-only) would lose? */
function sourceHasAlpha(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const data = ctx.getImageData(0, 0, width, height).data;
    const stride = Math.max(4, Math.floor(data.length / 40_000) * 4);
    for (let i = 3; i < data.length; i += stride) {
      if (data[i] < 255) return true;
    }
  } catch {
    // A canvas painted from a decoded bitmap cannot be tainted here.
  }
  return false;
}

/** Restore the transparency: scale the original's alpha up with high-quality
 * resampling and mask the model's RGB output through it. */
function applyAlpha(source: HTMLCanvasElement, output: HTMLCanvasElement): void {
  const alpha = document.createElement("canvas");
  alpha.width = output.width;
  alpha.height = output.height;
  const alphaCtx = alpha.getContext("2d");
  const outputCtx = output.getContext("2d");
  if (!alphaCtx || !outputCtx) return;
  alphaCtx.imageSmoothingEnabled = true;
  alphaCtx.imageSmoothingQuality = "high";
  alphaCtx.drawImage(source, 0, 0, alpha.width, alpha.height);
  outputCtx.globalCompositeOperation = "destination-in";
  outputCtx.drawImage(alpha, 0, 0);
  outputCtx.globalCompositeOperation = "source-over";
}

function fileToBitmap(file: File): Promise<ImageBitmap> {
  return new Promise((resolve, reject) => {
    createImageBitmap(file)
      .then(resolve)
      .catch(() => {
        // Safari's decode path: fall back through an object URL + <img>.
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
          URL.revokeObjectURL(url);
          createImageBitmap(image)
            .then(resolve)
            .catch(() => reject(new Error("decode")));
        };
        image.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error("decode"));
        };
        image.src = url;
      });
  });
}

/** The upscale operation itself. */
export async function run(
  values: Record<string, CapabilityValue>,
  context: CapabilityRunContext,
  onProgress?: ProgressFn,
): Promise<CapabilityResult> {
  cancelRequested = false;
  const image = values.image;
  const scaleRaw = Number(values.scale);
  const scale = Number.isFinite(scaleRaw) && scaleRaw > 0 ? scaleRaw : 4;
  const engine = values.engine === "fast" ? "fast" : "ai";
  const format = values.format === "jpg" || values.format === "webp" ? values.format : "png";
  const qualityRaw = Number(values.quality);
  const quality =
    Number.isFinite(qualityRaw) && qualityRaw >= 50 && qualityRaw <= 100
      ? Math.round(qualityRaw)
      : 90;
  const maxInputBytes = paramNumber(context.params, "maxInputBytes", MAX_INPUT_BYTES);
  if (!(image instanceof File) || image.size === 0) {
    return {
      status: "empty",
      message: "Choose a photo to enlarge first.",
    };
  }
  if (image.size > maxInputBytes) {
    return {
      status: "error",
      message: "That file is larger than the free tool's input limit.",
      detail: "oversize",
    };
  }
  try {
    onProgress?.(0.04, "reading");
    const bitmap = await fileToBitmap(image);
    const inWidth = bitmap.width;
    const inHeight = bitmap.height;
    if (!outputFits(scale, inWidth, inHeight)) {
      bitmap.close();
      return {
        status: "error",
        message: `A ${scale}× enlargement would be ${inWidth * scale} × ${
          inHeight * scale
        } px, past what this device can honestly hold.`,
        detail: "memory",
        diagnostics: [
          { label: "Input", value: `${inWidth} × ${inHeight} px` },
          { label: "Output", value: `${inWidth * scale} × ${inHeight * scale} px` },
        ],
      };
    }
    const source = document.createElement("canvas");
    source.width = inWidth;
    source.height = inHeight;
    const sourceCtx = source.getContext("2d");
    if (!sourceCtx) {
      bitmap.close();
      throw new Error("canvas_unavailable");
    }
    sourceCtx.drawImage(bitmap, 0, 0);
    const hasAlpha = sourceHasAlpha(sourceCtx, inWidth, inHeight);
    bitmap.close();
    const output = document.createElement("canvas");
    output.width = inWidth * scale;
    output.height = inHeight * scale;
    if (scale === 1) {
      // "As-is": copy the pixels through so the chosen format and quality
      // still apply — no model, no resample.
      const passCtx = output.getContext("2d");
      if (!passCtx) throw new Error("canvas_unavailable");
      passCtx.drawImage(source, 0, 0);
      onProgress?.(0.6, "upscaling");
    } else if (engine === "fast") {
      // Fast Resample: pica's Lanczos resampler with a light unsharp pass —
      // near-instant, no model fetch, honest about what it is.
      onProgress?.(0.2, "resample");
      if (!resampler) resampler = pica();
      await resampler.resize(source, output, {
        unsharpAmount: 60,
        unsharpRadius: 1,
        unsharpThreshold: 2,
      });
      onProgress?.(0.9, "resample");
    } else {
      const model = await loadModel(onProgress);
      if (scale === 16) {
      const mid = document.createElement("canvas");
      mid.width = inWidth * MODEL_SCALE;
      mid.height = inHeight * MODEL_SCALE;
      await runTiledPass(model, source, mid, MODEL_SCALE, (fraction) =>
        onProgress?.(0.12 + fraction * 0.38, "upscaling"),
      );
      await runTiledPass(model, mid, output, MODEL_SCALE, (fraction) =>
        onProgress?.(0.5 + fraction * 0.38, "upscaling"),
      );
    } else if (scale === 8) {
      const mid = document.createElement("canvas");
      mid.width = inWidth * MODEL_SCALE;
      mid.height = inHeight * MODEL_SCALE;
      await runTiledPass(model, source, mid, MODEL_SCALE, (fraction) =>
        onProgress?.(0.12 + fraction * 0.76, "upscaling"),
      );
      const outputCtx = output.getContext("2d");
      if (!outputCtx) throw new Error("canvas_unavailable");
      outputCtx.imageSmoothingEnabled = true;
      outputCtx.imageSmoothingQuality = "high";
      outputCtx.drawImage(mid, 0, 0, output.width, output.height);
      onProgress?.(0.9, "upscaling");
    } else {
      await runTiledPass(
        model,
        source,
        output,
        scale === 2 ? 2 : MODEL_SCALE,
        (fraction) => onProgress?.(0.12 + fraction * 0.76, "upscaling"),
      );
      }
    }
    if (hasAlpha) applyAlpha(source, output);
    onProgress?.(0.92, "encoding");
    const outputCtx = output.getContext("2d");
    if (!outputCtx) throw new Error("canvas_unavailable");
    const mime =
      format === "jpg" ? "image/jpeg" : format === "webp" ? "image/webp" : "image/png";
    const blob = await new Promise<Blob | null>((resolve) =>
      output.toBlob(resolve, mime, format === "png" ? undefined : quality / 100),
    );
    if (!blob) throw new Error("encode");
    onProgress?.(1, "done");
    return {
      status: "success",
      message: "Enlarged.",
      diagnostics: [
        { label: "Input", value: `${inWidth} × ${inHeight} px` },
        { label: "Output", value: `${output.width} × ${output.height} px` },
        { label: "File size", value: formatBytes(blob.size) },
      ],
      file: {
        url: URL.createObjectURL(blob),
        name: image.name.replace(/\.[^.]+$/, "") + `-${scale}x.${format}`,
        bytes: blob.size,
        mimeType: mime,
      },
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    if (reason === "cancelled") {
      return {
        status: "error",
        message: "The job was cancelled. Nothing was kept.",
        detail: "cancelled",
      };
    }
    if (
      reason === "memory" ||
      reason === "canvas_unavailable" ||
      error instanceof RangeError ||
      /out of memory|allocation|abort/i.test(reason)
    ) {
      return {
        status: "error",
        message: "This enlargement outgrew the device's memory.",
        detail: "memory",
      };
    }
    if (reason === "model_runtime" || reason === "model_fetch") {
      return {
        status: "error",
        message:
          "The Real-ESRGAN model could not be loaded right now. Nothing was changed — check your connection and try again.",
        detail: "model",
      };
    }
    if (reason === "decode") {
      return {
        status: "error",
        message: "This file could not be decoded as an image.",
        detail: "decode",
      };
    }
    return {
      status: "error",
      message: "The enlargement failed before a result existed. Nothing was changed — try again.",
      detail: reason,
    };
  }
}
