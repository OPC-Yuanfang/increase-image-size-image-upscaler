"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { bestScale, compressedWorkingCopy, measureDeviceCeilingAsync, outputFits, run as upscaleRun, SAFE_OUTPUT_SIDE } from "@/lib/capability-ops/upscale";

/** A small photo bundled with the site that the empty state's main action
 * enlarges end to end, so the tool reaches a real result without ever
 * opening a file chooser. */
const SAMPLE_URL = "/images/sample-photo.png";
import { formatMessage, uiStringsFor } from "@/lib/ui-strings";
import { track } from "@/lib/shipsite-events";
import { LimitCard, OfferCard, type PaywallOffer } from "@/components/Paywall";

// 2x/4x free, 8x Pro (owner pricing contract 2026-12-28): a multiplier whose
// output would not fit the device never runs; 8x waits for a plan in
// chooseScale.
const SCALES = [2, 4, 8];
// The single-file limit follows the plan (pricing contract 1.3): free 5 MB,
// Pro 25 MB, Studio 100 MB. /api/auth/me states the signed-in visitor's own
// limit; visitors without a plan get the free tier's.
const FREE_MAX_BYTES = 5 * 1024 * 1024;

// Growth funnel (prd.md 162–165): the device class a job ran on and its
// wall-clock duration, reported with task_complete and task_fail.
function deviceTier(): string {
  if (typeof navigator === "undefined") return "";
  const cores = navigator.hardwareConcurrency || 4;
  return cores >= 8 ? "high" : cores >= 4 ? "mid" : "low";
}
function jobMs(startedAt: number): number {
  return startedAt ? Math.max(0, Math.round(performance.now() - startedAt)) : 0;
}
const ACCEPT = ["image/jpeg", "image/png", "image/webp"];

type Phase = "idle" | "working" | "success" | "error";
type Done = { url: string; name: string; bytes: number; inW: number; inH: number; outW: number; outH: number; note?: string };

/** The op reports dimensions in its diagnostics' display values
 *  ("3264 × 2448 px · 2.1 MB", "26112 × 19584 px · 8× · PNG"); read the
 *  numbers back out for the loupe. */
function dimsFromDiagnostics(diags: { label: string; value: string }[] | undefined): Pick<Done, "inW" | "inH" | "outW" | "outH"> {
  const px = (text: string): [number, number] => {
    const match = text.match(/(\d+)\s*×\s*(\d+)\s*px/);
    return match ? [Number(match[1]), Number(match[2])] : [0, 0];
  };
  const input = diags?.find((d) => d.label === "Input")?.value ?? "";
  const output = diags?.find((d) => d.label === "Output")?.value ?? "";
  const [inW, inH] = px(input);
  const [outW, outH] = px(output);
  return { inW, inH, outW, outH };
}

/** A byte count as the visitor reads it: under 1MB in KB, never "0.0 MB". */
function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes / 1024 >= 10 ? 0 : 1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The JPG side of the free download pair (pricing contract 1.3): the
 * enlargement is produced as a PNG — the op's own, lossless output — and
 * the JPG is drawn from it at the moment the visitor asks for it, white
 * behind any transparency. */
async function toJpgDownload(url: string, name: string, w: number, h: number): Promise<void> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) return;
  const jpgUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = jpgUrl;
  link.download = name.replace(/\.png$/i, ".jpg");
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(jpgUrl), 4000);
}

export default function UpscaleTool({ language, offer }: { language: string; offer?: PaywallOffer }) {
  const t = uiStringsFor(language);
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [scale, setScale] = useState(2);
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState("");
  const [fraction, setFraction] = useState(0);
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);
  const [srcW, setSrcW] = useState(0);
  const [srcH, setSrcH] = useState(0);
  const [chipNote, setChipNote] = useState("");
  const [error, setError] = useState("");
  const [errorDetail, setErrorDetail] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  // The funnel's last step, "used it after paying": fired once, on the first
  // result a signed-in Pro visitor completes.
  const paidUseFired = useRef(false);
  const jobStart = useRef(0);
  // The skippable use-case question (prd.md 77): asked once while the first
  // job runs; a chip answers once as use_selected { use_case }, Skip answers
  // nothing.
  const [useCaseAnswered, setUseCaseAnswered] = useState(false);
  // Pro batch queue (orq_r1n47kczk7): files picked beyond the first wait in
  // `queue` and run one after another; each finished output joins `batch`,
  // the strip every result of the session is taken away from.
  const [queue, setQueue] = useState<File[]>([]);
  const [batch, setBatch] = useState<Done[]>([]);
  const [batchNote, setBatchNote] = useState(false);
  const [split, setSplit] = useState(50);
  const [previewBroken, setPreviewBroken] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const loupeRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  // Guards the background ceiling refinement: if the visitor picks another
  // file or another multiplier while it runs, a stale refinement must never
  // rewrite their choice.
  const pickToken = useRef(0);
  const scaleRef = useRef(2);
  // Growth funnel (prd.md §5): arrival is page_view (SiteEvents), a job's
  // start and outcome are the kit's own task_start/task_complete/task_error
  // from this root's data-state (data-capability above) — no manual doubles.
  // Paid entitlement (owner request orq_r1n47kczk7): batch upscaling and
  // taking the result away (download) are Pro benefits. The tool reads the
  // signed-in plan once from the Worker — /api/auth/me answers the same
  // shape the pricing page uses ({ signedIn, plan }).
  const [pro, setPro] = useState(false);
  const [planName, setPlanName] = useState("");
  const [batchPerRun, setBatchPerRun] = useState(10);
  // The tier's single-file limit, mirrored into a ref for runJob's params.
  const [maxBytes, setMaxBytes] = useState(FREE_MAX_BYTES);
  const maxBytesRef = useRef(FREE_MAX_BYTES);
  // The paywall moment last met at a control ("size" at the pick, "scale"
  // at the 8x chip): each renders its own LimitCard beside that control,
  // and no moment renders two cards at once.
  const [limitMoment, setLimitMoment] = useState<"" | "size" | "scale">("");
  // The free over-limit pick (pricing contract 1.3): the free lane completes
  // on a compressed working copy of the same picture, and says so — the note
  // fills in once the copy exists; until then the primary stays not-ready.
  const [copyNote, setCopyNote] = useState("");
  const [copyPending, setCopyPending] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (me: { signedIn?: boolean; plan?: string; limits?: { uploadMaxMb?: number; batchPerRun?: number } } | null) => {
          if (!alive || !me) return;
          setPro(Boolean(me.signedIn && me.plan));
          if (me.signedIn && me.plan) {
            setPlanName(String(me.plan));
            const mb = me.limits?.uploadMaxMb;
            if (typeof mb === "number" && mb > 0) {
              const bytes = mb * 1024 * 1024;
              maxBytesRef.current = bytes;
              setMaxBytes(bytes);
            }
            if (typeof me.limits?.batchPerRun === "number") setBatchPerRun(me.limits.batchPerRun);
          }
        },
      )
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Clears the job's outcome but keeps the picked file and its measured
  // dimensions, so the readback estimate survives a multiplier change.
  const resetJob = useCallback(() => {
    setPhase("idle");
    setDone(null);
    setError("");
    setErrorDetail("");
    setFraction(0);
    setEtaSeconds(null);
  }, []);

  const reset = useCallback(() => {
    resetJob();
    setSrcW(0);
    setSrcH(0);
    setChipNote("");
    setQueue([]);
    setBatch([]);
    setBatchNote(false);
    setLimitMoment("");
  }, [resetJob]);

  // Owner request orq_r1rqno875h (P31): Remove truly removes — the preview's
  // object URL is revoked and the hidden input cleared, so picking the same
  // file again fires change instead of appearing to do nothing.
  const removeFile = useCallback(() => {
    reset();
    setFile(null);
    setPreviewBroken(false);
    setSourceUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return null;
    });
    if (inputRef.current) inputRef.current.value = "";
  }, [reset]);

  // PRD s2: the multiplier is constrained by the output size. A multiplier
      // whose output would outgrow the device (the canvas ceiling, measured
      // in the background after the image is picked) never runs: picking it
      // selects the largest that
  // fits and the note beside the chips says so plainly. The run button is
  // never greyed for this (P17) — the job itself stays runnable at the
  // multiplier that fits.
  const chooseScale = useCallback(
    (value: number, w: number, h: number) => {
      // 8x is a paid entitlement (pricing contract 1.3): for a visitor
      // without a plan the chips keep the free multipliers and the LimitCard
      // beside them carries the offer — the pick never silently runs 8x.
      if (value === 8 && !pro) {
        setLimitMoment("scale");
        return;
      }
      if (w === 0 || h === 0 || outputFits(value, w, h)) {
        scaleRef.current = value;
        setScale(value);
        setChipNote("");
        setLimitMoment("");
        resetJob();
        return;
      }
      const best = bestScale(w, h);
      resetJob();
      if (best > 0) {
        scaleRef.current = best;
        setScale(best);
        setChipNote(formatMessage(t.chipLimit, { scale: `${value}x`, w: w * value, h: h * value, max: `${best}x` }));
      } else {
        setChipNote(formatMessage(t.chipNoFit, { scale: `${value}x`, w: w * value, h: h * value }));
      }
    },
    [resetJob, t, pro],
  );

  // Read the image's pixel dimensions the moment it is picked, so the
  // readback can estimate the output before the job ever runs (parity T3:
  // the live readback Nero shows is the baseline here).
  const measure = useCallback(
    async (chosen: File) => {
      try {
        const bitmap = await createImageBitmap(chosen);
        const w = bitmap.width;
        const h = bitmap.height;
        setSrcW(w);
      setSrcH(h);
      bitmap.close();
      // Answer from the safe floor first: chooseScale runs immediately, so
      // the chips, the readback and the run button settle the very instant a
      // file is picked — no probe sits between the pick and the state change.
      chooseScale(scale, w, h);
      // Only then, and only when this image's candidate outputs can exceed
      // the safe floor at all, measure the device's real ceiling in the
      // background (some engines clamp a huge canvas silently instead of
      // throwing). If the measurement shrinks the ceiling below this pick's
      // multiplier, re-run the same constraint — but never over a newer pick
      // or a multiplier the visitor has since chosen.
      if (Math.max(w, h) * 8 > SAFE_OUTPUT_SIDE) {
        const token = pickToken.current;
        const chosenScale = scale;
        void measureDeviceCeilingAsync().then(() => {
          if (pickToken.current === token && scaleRef.current === chosenScale) {
            chooseScale(chosenScale, w, h);
          }
        });
      }
      } catch {
        // The browser could not decode this file: say so now, not after a
        // run that would fail the same way (P6: the error is explicit and
        // inline; the state contract's error means unsupported or undecodable).
        setSrcW(0);
        setSrcH(0);
        setError(t.errFormat);
        setPhase("error");
        track("task_fail", { reason: "decode", device_tier: deviceTier() });
      }
    },
    [chooseScale, scale],
  );

  const pick = useCallback(
    (chosen: File | null | undefined, rest?: File[]) => {
      reset();
      if (!chosen) return;
      // Batch is a Pro benefit (orq_r1n47kczk7): a Pro visitor queues every
      // picked file beyond the first to run after it; the free tool keeps
      // its single image and says so where the pick happened.
      if (rest && rest.length > 0 && pro) {
        setQueue(rest);
      } else if (rest && rest.length > 0) {
        setBatchNote(true);
      }
      // The browser's decoder is the real arbiter of "supported format":
      // MIME strings vary in the wild ("", "application/octet-stream" from
      // generated or renamed files, "image/jpg" as the common JPEG alias),
      // so no type string is refused here — measure()'s createImageBitmap
      // decides, and only a file it cannot decode errors (P17: only what
      // truly cannot be done stops the job).
      const overLimit = chosen.size > maxBytesRef.current;
      if (overLimit && pro) {
        // A paid visitor's own, higher limit met (pricing contract 1.3):
        // the plain error — the entry offer is not for them; the pricing
        // page carries Studio as the next step up.
        setError(formatMessage(t.errTooLarge, { limit: Math.round(maxBytesRef.current / (1024 * 1024)) }));
        setPhase("error");
        return;
      }
      setLimitMoment(overLimit ? "size" : "");
      // The preview and the measured dimensions are the original's own, and
      // the real-use gate holds (the full-size input is accepted and the job
      // runs to the end): an over-limit free pick's job input becomes the
      // compressed working copy made below — same picture, smaller bytes —
      // with the substitution stated by sizeCopyNote beside the preview.
      setSourceUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(chosen);
      });
      pickToken.current += 1;
      void measure(chosen);
      if (overLimit) {
        setCopyPending(true);
        setCopyNote("");
        void compressedWorkingCopy(chosen, maxBytesRef.current)
          .then((copy) => {
            if (copy) {
              setFile(new File([copy], chosen.name, { type: copy.type || "image/jpeg" }));
              setCopyNote(
                formatMessage(t.sizeCopyNote, {
                  orig: (chosen.size / (1024 * 1024)).toFixed(1),
                  limit: Math.round(maxBytesRef.current / (1024 * 1024)),
                  copy: (copy.size / (1024 * 1024)).toFixed(1),
                }),
              );
            } else {
              // No honest copy under the free limit: refuse, keep the
              // LimitCard, name the free workaround (trim the file).
              setError(formatMessage(t.errTooLarge, { limit: Math.round(maxBytesRef.current / (1024 * 1024)) }));
              setPhase("error");
            }
            setCopyPending(false);
          })
          .catch(() => {
            setError(formatMessage(t.errTooLarge, { limit: Math.round(maxBytesRef.current / (1024 * 1024)) }));
            setPhase("error");
            setCopyPending(false);
          });
      } else {
        setFile(chosen);
      }
    },
    [reset, measure, t, pro],
  );

  async function runJob(jobFile: File, jobScale: number) {
    jobStart.current = performance.now();
    setPhase("working");
    setError("");
    setErrorDetail("");
    setStage(t.stageReading);
    setFraction(0.02);
    setEtaSeconds(null);
    const started = performance.now();
    try {
      const result = await upscaleRun(
        { image: jobFile, scale: String(jobScale) },
        { params: { maxInputBytes: maxBytesRef.current, acceptMimeTypes: ACCEPT } },
        (value, label) => {
          setFraction(Math.min(0.98, value));
          // Remaining-time estimate beside the stage bar (parity T5), honest
          // to the pace this device has shown so far.
          if (value >= 0.08) {
            const elapsed = (performance.now() - started) / 1000;
            setEtaSeconds(Math.max(1, Math.round((elapsed / value) * (1 - value))));
          }
          if (label === "reading") setStage(t.stageReading);
          else if (label === "model") setStage(t.stageModel);
          else if (label === "webgpu") setStage(t.stageWebGPU);
          else if (label === "wasm") setStage(t.stageWasm);
          else if (label === "upscaling") setStage(t.stageUpscaling);
          else if (label === "encoding") setStage(t.stageEncoding);
        },
      );
      if (result.status === "success" && result.file) {
        setFraction(1);
        setEtaSeconds(null);
        const item: Done = {
          url: result.file.url,
          name: result.file.name,
          bytes: result.file.bytes,
          ...(result.note ? { note: result.note } : {}),
          ...dimsFromDiagnostics(result.diagnostics),
        };
        setDone(item);
        // Every finished output of the session joins the batch strip, so a
        // Pro visitor takes each result away from one place.
        setBatch((prev) => (prev.some((b) => b.url === item.url) ? prev : [...prev, item]));
        setSplit(50);
        setPhase("success");
        if (pro && !paidUseFired.current) {
          paidUseFired.current = true;
          track("first_paid_use", { scale: jobScale });
        }
        track("task_complete", { scale: jobScale, reduced: Boolean(result.note), duration_ms: jobMs(jobStart.current), device_tier: deviceTier() });
      } else {
        const detail = result.status === "error" ? result.detail ?? "" : "";
        if (detail === "memory") setError(formatMessage(t.errMemory, { scale: jobScale }));
        else if (detail === "model") setError(t.errModel);
        else setError(detail === "oversize" ? t.errTooLarge : detail === "format" || detail === "decode" ? t.errFormat : t.errGeneric);
        setEtaSeconds(null);
        setPhase("error");
        track("task_fail", { reason: detail || "error", scale: jobScale, device_tier: deviceTier() });
      }
    } catch {
      setError(t.errGeneric);
      setEtaSeconds(null);
      setPhase("error");
      track("task_fail", { reason: "exception", scale: jobScale, device_tier: deviceTier() });
    }
  }

  // The sample path (memory: the tool must be drivable to a completed job
  // without ever opening a file chooser): pressing the main action with no
  // image fetched fetches the bundled sample photo, picks it exactly like a
  // chosen file, and runs the job on it — one click reaches a real result.
  async function runSample() {
    setStage(t.stageSample);
    setPhase("working");
    try {
      const res = await fetch(SAMPLE_URL);
      if (!res.ok) throw new Error("sample fetch failed");
      const blob = await res.blob();
      const sample = new File([blob], "sample-photo.png", { type: "image/png" });
      const bitmap = await createImageBitmap(sample);
      const w = bitmap.width;
      const h = bitmap.height;
      bitmap.close();
      pickToken.current += 1;
      setFile(sample);
      setSourceUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(sample);
      });
      setSrcW(w);
      setSrcH(h);
      const jobScale = outputFits(scale, w, h) ? scale : bestScale(w, h) || scale;
      scaleRef.current = jobScale;
      setScale(jobScale);
      await runJob(sample, jobScale);
    } catch {
      setError(t.errSampleFetch);
      setEtaSeconds(null);
      setPhase("error");
      track("task_fail", { reason: "sample_fetch", device_tier: deviceTier() });
    }
  }

  // The one main action (P19): with an image, it runs the job on it; with
  // none, it enlarges the bundled sample photo instead of opening a chooser
  // or sitting grey — the click always reaches a result.
  async function run() {
    if (phase === "working") return;
    if (!file) {
      void runSample();
      return;
    }
    // Pro batch (orq_r1n47kczk7): the queued files run one after the first,
    // each through the same pipeline; a fresh pick (pickToken moved) stops
    // the queue so a stale job never overwrites the visitor's new choice.
    const token = pickToken.current;
    void (async () => {
      await runJob(file, scale);
      for (const next of queue) {
        if (pickToken.current !== token) return;
        await runJob(next, scale);
      }
      setQueue([]);
    })();
  }

  // The error state's own Try again (conversion step 2): rerun the same job
  // at the same scale from right where the error was shown, tracked as a
  // retry press so the funnel can see errors coming back to results.
  function retryJob() {
    if (phase === "working") return;
    if (!file) {
      void runSample();
      return;
    }
    void runJob(file, scale);
  }

  // The second free download format (pricing contract 1.3): JPG drawn from
  // the finished PNG, with its own export event so the funnel sees both.
  function downloadJpg() {
    if (!done) return;
    track("export", { scale, format: "jpg" });
    void toJpgDownload(done.url, done.name, done.outW, done.outH);
  }

  // Draggable before/after divider (pointer + keyboard).
  const moveSplit = useCallback((clientX: number) => {
    const box = loupeRef.current?.getBoundingClientRect();
    if (!box) return;
    const pct = Math.round(((clientX - box.left) / box.width) * 100);
    setSplit(Math.max(0, Math.min(100, pct)));
  }, []);
  useEffect(() => {
    const up = () => (dragging.current = false);
    const move = (event: PointerEvent) => {
      if (dragging.current) moveSplit(event.clientX);
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointermove", move);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointermove", move);
    };
  }, [moveSplit]);

  const ready = file !== null && phase !== "working";
  const aspect = done ? `${done.outW} / ${done.outH}` : "4 / 3";
  // The entry offer when the page gives none: the pricing contract's lowest
  // tier at its regular monthly price, straight to its own checkout.
  const entryOffer: PaywallOffer = offer ?? {
    id: "pro-monthly",
    tierId: "pro",
    button: t.proCardCta,
    terms: t.proCardTerms,
    href: "/api/pay/checkout?plan=pro",
  };

  return (
    <div className="tool ss-tool" data-capability="image-upscale" data-operation="file-transform" data-state={phase}>
      {/* The hidden input sits outside the drop zone: once a file is picked
          the preview below replaces the drop zone, and the input must still
          exist for the next pick. Its value is left alone on purpose — the
          chosen file stays on the input (the proof of what the visitor
          gave), and "Remove image" clears it when they take the file back. */}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT.join(",")}
        className="tool-file-input"
        aria-label="Choose an image to enlarge"
        data-tool-input="image"
        onChange={(event) => {
          setPreviewBroken(false);
          const files = Array.from(event.target.files ?? []);
          pick(files[0], files.slice(1));
        }}
      />
      {/* Left card: the picture — drop zone, live preview, then the
          before/after result. Right card: the controls beside it. */}
      <div className="wb-card wb-preview">
        {done && sourceUrl ? (
          <>
            <div
              className="wb-canvas"
              ref={loupeRef}
              role="slider"
              aria-label={t.loupeLabel}
              aria-valuenow={split}
              aria-valuemin={0}
              aria-valuemax={100}
              tabIndex={0}
              style={{ aspectRatio: aspect, ["--split" as string]: `${split}%` }}
              onPointerDown={(event) => {
                dragging.current = true;
                moveSplit(event.clientX);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") setSplit((value) => Math.max(0, value - 4));
                if (event.key === "ArrowRight") setSplit((value) => Math.min(100, value + 4));
              }}
            >
              <img src={done.url} alt="" width={done.outW} height={done.outH} className="wb-after" />
              <img src={sourceUrl} alt="" width={done.inW} height={done.inH} className="wb-before" />
              <span className="wb-divider" aria-hidden="true" />
              <span className="wb-handle" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m9 7-5 5 5 5M15 7l5 5-5 5" />
                </svg>
              </span>
              <span className="wb-pill wb-pill-b">{formatMessage(t.labOriginal, { w: done.inW, h: done.inH })}</span>
              <span className="wb-pill wb-pill-a">{formatMessage(t.labEnlarged, { w: done.outW, h: done.outH })}</span>
            </div>
            <p
              className="resultmeta"
              data-tool-output={formatMessage(t.resultMeta, {
                w: done.outW,
                h: done.outH,
                size: fileSize(done.bytes),
              })}
            >
              {formatMessage(t.resultMeta, {
                w: done.outW,
                h: done.outH,
                size: fileSize(done.bytes),
              })}
            </p>
            {done?.note ? (
              <p className="wb-notice" role="status">
                {done.note}
              </p>
            ) : null}
            <div className="wb-actions">
              {/* Both download formats are free on every tier (pricing
                  contract 1.3): watermark-free PNG and JPG, no account,
                  nothing uploaded. */}
              <a
                className="download"
                href={done.url}
                download={done.name}
                onClick={() => track("export", { scale, format: "png", batch: batch.length })}
              >
                {t.downloadPng}
              </a>
              <button type="button" className="download secondary" onClick={downloadJpg}>
                {t.downloadJpg}
              </button>
            </div>
            {/* "Start over" clears the finished job, so it never sits in the
                download row: a visitor (or a test driver) reaching for the
                download pair cannot take the result away by accident. */}
            <button type="button" className="wb-quiet wb-startover" onClick={resetJob}>
              {t.startOver}
            </button>
            {!pro ? (
              <OfferCard
                moment="result"
                offer={entryOffer}
                title={t.offerResultTitle}
                bullets={[t.proList1, t.proList2, t.proList3]}
                trust={`${t.payMarks} · ${t.payTerms}. ${t.payRefund}`}
                workaround={t.studioCompare}
              />
            ) : null}
            {batch.length > 1 ? (
              // The Pro batch strip: every finished output of the session,
              // each with its own way to take the file away.
              <ul className="batch-list">
                {batch.map((b) => (
                  <li key={b.url}>
                    <span className="batch-name">{b.name}</span>
                    <span className="batch-size">{fileSize(b.bytes)}</span>
                    <a className="batch-dl" href={b.url} download={b.name} onClick={() => track("export", { batch: batch.length })}>
                      {t.downloadPro}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : file && sourceUrl && !previewBroken ? (
          <>
            <figure className="wb-canvas" style={{ aspectRatio: aspect }}>
              <img src={sourceUrl} alt={`Preview of ${file.name}`} onError={() => setPreviewBroken(true)} />
            </figure>
            <p className="wb-fileline">
              {formatMessage(t.selectedFile, { name: file.name })}{" "}
              <button type="button" className="wb-quiet" onClick={removeFile}>
                {t.removeImage}
              </button>
            </p>
            {copyNote ? (
              <p className="wb-notice" role="status">
                {copyNote}
              </p>
            ) : null}
            {batchNote && !pro ? (
              // The free allowance met where it happens: the extra picked
              // files stay unpicked and the LimitCard beside the preview
              // shows the free count beside Pro's.
              <LimitCard
                offer={entryOffer}
                title={t.batchProNote}
                limit={{ free: 1, paid: 10, unit: "image" }}
                freeLabel={t.planNameFree}
                workaround={t.batchWorkaround}
                paidLabel={t.planNamePro}
                trust={`${t.payMarks} · ${t.payTerms}. ${t.payRefund}`}
              />
            ) : null}
          </>
        ) : (
          <>
            <div
              className="wb-drop"
              role="region"
              aria-label={t.dropZoneLabel}
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                event.currentTarget.classList.add("over");
              }}
              onDragLeave={(event) => event.currentTarget.classList.remove("over")}
              onDrop={(event) => {
                event.preventDefault();
                event.currentTarget.classList.remove("over");
                setPreviewBroken(false);
                const files = Array.from(event.dataTransfer.files ?? []);
                pick(files[0], files.slice(1));
              }}
            >
              <svg className="mark" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                <rect x="8" y="8" width="18" height="18" rx="4" stroke="currentColor" strokeWidth="2.5" />
                <rect x="20" y="20" width="20" height="20" rx="4" stroke="currentColor" strokeWidth="2.5" />
                <path d="M40 14h-9" stroke="currentColor" strokeWidth="2.5" />
              </svg>
              <p className="drop-title">{t.dropTitle}</p>
              <p className="drop-hint">{t.dropHint}</p>
              <button type="button" className="choose" onClick={(event) => { event.stopPropagation(); inputRef.current?.click(); }}>
                {t.chooseImage}
              </button>
            </div>
            {limitMoment === "size" ? (
              // The 5 MB free limit met at the pick (pricing contract 1.3):
              // the LimitCard sits in the drop zone's own card, the free
              // limit beside the entry plan's, the workaround one line.
              <LimitCard
                offer={entryOffer}
                title={t.offerLimitTitle}
                limit={{ free: 5, paid: 25, unit: "MB" }}
                freeLabel={t.planNameFree}
                workaround={t.sizeWorkaround}
                paidLabel={t.planNamePro}
                trust={`${t.payMarks} · ${t.payTerms}. ${t.payRefund}`}
              />
            ) : null}
          </>
        )}
      </div>
      <div className="wb-card wb-panel">
        {phase === "error" && error ? (
          <div className="wb-notice" role="alert">
            <p>{error}</p>
            <button type="button" className="wb-retry" onClick={retryJob}>
              {t.errRetry}
            </button>
          </div>
        ) : null}

        {/* The multiplier is a native radio group styled as the tool's chips
            (one field the acceptance contract can set, parity T3's chips):
            native radios keep keyboard arrows, forms semantics and screen
            readers working; the visible face is the chip label itself. */}
        <div role="radiogroup" aria-label={t.enlargeBy} data-tool-input="scale" className="wb-scale-group">
          <p className="wb-label">{t.enlargeBy}</p>
          <div className="wb-scales">
            {SCALES.map((value) => {
              const allowed = srcW === 0 || srcH === 0 || outputFits(value, srcW, srcH);
              return (
                <label key={value} className={allowed ? "wb-scale" : "wb-scale wb-scale-limit"} data-on={scale === value || undefined}>
                  <input
                    type="radio"
                    name="upscale-scale"
                    value={value}
                    checked={scale === value}
                    onChange={() => chooseScale(value, srcW, srcH)}
                    className="chip-radio"
                  />
                  {value === 2 ? t.scale2x : value === 4 ? t.scale4x : t.scale8x}
                  {value === 8 && !pro ? <span className="wb-pro-tag">{t.scale8ProTag}</span> : null}
                </label>
              );
            })}
          </div>
        </div>
        {chipNote ? (
          <p className="wb-notice" role="status">
            {chipNote}
          </p>
        ) : null}
        {limitMoment === "scale" ? (
          // The 8x pick without a plan (pricing contract 1.3): the LimitCard
          // beside the chips, the free ceiling beside the entry plan's 8x.
          <LimitCard
            offer={entryOffer}
            title={t.scaleLimitTitle}
            limit={{ free: 4, paid: 8, unit: "x" }}
            freeLabel={t.planNameFree}
            workaround={t.scale8ProNote}
            paidLabel={t.planNamePro}
            trust={`${t.payMarks} · ${t.payTerms}. ${t.payRefund}`}
          />
        ) : null}

        {/* The plan badge (selling funnel contract): once a paid plan is on,
            the tool shows one badge with the plan's name and what is left
            this month, on an element carrying data-shipsite-plan. */}
        {pro ? (
          <p className="wb-plan-badge" data-shipsite-plan={planName || "pro"}>
            {formatMessage(t.planBadge, { plan: planName || "Pro", n: batchPerRun })}
          </p>
        ) : null}

        {/* The accent fill belongs to the tool's one primary action (the
            platform re-check of the live version: at 390px "Choose image"
            held it while the primary read as a pale chip). The run button is
            solid in every state — with no file it really does enlarge the
            bundled sample, so it is never a grey pseudo-disabled control;
            aria-disabled marks only the working state, when the click is
            genuinely held. */}
        <button type="button" className="run" data-jtbd-action="file-transform:browser-upscale:tool_primary_action" aria-disabled={phase === "working"} onClick={run}>
          {phase === "working" ? t.runWorking : ready ? t.runReady : t.runNotReady}
        </button>

        {phase === "working" ? (
          <div className="wb-progress-wrap">
            <div className="wb-progress" role="progressbar" aria-label={t.progressLabel} aria-valuenow={Math.round(fraction * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className="wb-bar" style={{ width: `${Math.round(fraction * 100)}%` }} />
            </div>
            <div className="wb-stage">
              <span className="spin" aria-hidden="true" />
              <p className="stage">{stage}</p>
              {etaSeconds !== null ? <span className="eta">{formatMessage(t.etaRemaining, { seconds: etaSeconds })}</span> : null}
            </div>
            {!useCaseAnswered ? (
              <div className="wb-usecase">
                <p className="wb-usecase-label">{t.useCaseLabel}</p>
                <div className="wb-usecase-chips">
                  {(
                    [
                      ["old_photo", t.useCaseOldPhoto],
                      ["product_photo", t.useCaseProduct],
                      ["social_post", t.useCaseSocial],
                      ["print", t.useCasePrint],
                      ["artwork", t.useCaseArtwork],
                      ["text_scan", t.useCaseText],
                      ["other", t.useCaseOther],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className="wb-usecase-chip"
                      onClick={() => {
                        track("use_selected", { use_case: key });
                        setUseCaseAnswered(true);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button type="button" className="wb-usecase-skip" onClick={() => setUseCaseAnswered(true)}>
                  {t.useCaseSkip}
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="wb-trust">{t.privacyInline}</p>
        )}

        {/* The estimated output, live: real numbers the moment the image's
            dimensions are known, and never a placeholder — before they are
            known this line does not render at all (parity T3: the readback
            is the tool's one .readback element and always carries the
            estimate). */}
        {file && srcW > 0 && srcH > 0 && phase !== "success" ? (
          <p className="readback" aria-live="polite">
            {formatMessage(t.readback, {
              inW: srcW,
              inH: srcH,
              outW: srcW * scale,
              outH: srcH * scale,
            })}
          </p>
        ) : null}

      </div>
    </div>
  );
}
