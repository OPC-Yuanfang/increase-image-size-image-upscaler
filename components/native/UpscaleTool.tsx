"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { measureDeviceCeilingAsync, outputFits, run as upscaleRun, SAFE_OUTPUT_SIDE } from "@/lib/capability-ops/upscale";

/** A small photo bundled with the site that the empty state's main action
 * enlarges end to end, so the tool reaches a real result without ever
 * opening a file chooser. */
const SAMPLE_URL = "/images/sample-photo.png";
import { formatMessage, uiStringsFor } from "@/lib/ui-strings";
import { track } from "@/lib/shipsite-events";
import { LimitCard, OfferCard, offerIsShowable, type PaywallOffer } from "@/components/Paywall";

// 2x and 4x run in the visitor's browser (the free lane, the pricing
// contract); 8x is the paid cloud lane — the cloud engine owns its output
// size, so its chip is never constrained by this device's canvas ceiling.
const SCALES = [2, 4, 8];
const MAX_BYTES = 20 * 1024 * 1024;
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

export default function UpscaleTool({ language, offer: offerProp }: { language: string; offer?: PaywallOffer }) {
  const t = uiStringsFor(language);
  // The pricing contract's entry offer (Pro, $6 a month), checked out at the
  // Worker's own checkout; a page may pass a tuned offer, but the tool never
  // falls back to a link that is not the entry tier's checkout.
  const offer: PaywallOffer =
    offerProp ?? {
      id: "pro",
      tierId: "pro",
      button: t.offerCta,
      terms: t.payTerms,
      href: "/api/pay/checkout?plan=pro",
    };
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [scale, setScale] = useState(2);
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState("");
  const [fraction, setFraction] = useState(0);
  // Which lane the current job runs on: the browser's own (2x/4x) or the
  // paid cloud lane (8x) — the progress bar draws the cloud's wait as an
  // indeterminate sweep, since the Worker reports no fraction.
  const [lane, setLane] = useState<"browser" | "cloud">("browser");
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
  // Growth funnel (strat-2026-12-11-fbf21bec): visit on mount, use on every
  // press of the main action (retries counted, hence the press number in the
  // event's dedupe props), result on success and failure on each error path.
  const pressCount = useRef(0);
  useEffect(() => {
    track("visit", { path: "/" });
  }, []);

  // Paid entitlement (owner request orq_r1n47kczk7): batch upscaling and
  // taking the result away (download) are Pro benefits. The tool reads the
  // signed-in plan once from the Worker — /api/auth/me answers the same
  // shape the pricing page uses ({ signedIn, plan }).
  const [pro, setPro] = useState(false);
  // proRef lets the file-picker guard see the current plan without adding
  // `pro` to pick's callback deps (a stale false would cap Pro uploads at 20 MB).
  const proRef = useRef(false);
  useEffect(() => {
    proRef.current = pro;
  }, [pro]);
  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((me: { signedIn?: boolean; plan?: unknown } | null) => {
        if (alive && me) setPro(Boolean(me.signedIn && me.plan));
      })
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
      if (w === 0 || h === 0 || outputFits(value, w, h)) {
        scaleRef.current = value;
        setScale(value);
        setChipNote("");
        resetJob();
        return;
      }
      // The browser lane's largest honest multiplier for this device: 4x,
      // else 2x — 8x is never a browser-lane result (the contract's cloud
      // lane runs it on the site's Worker).
      const best = outputFits(4, w, h) ? 4 : outputFits(2, w, h) ? 2 : 0;
      resetJob();
      if (best > 0) {
        scaleRef.current = best;
        setScale(best);
        setChipNote(formatMessage(t.chipLimit, { scale: `${value}x`, w: w * value, h: h * value, max: `${best}x` }));
      } else {
        setChipNote(formatMessage(t.chipNoFit, { scale: `${value}x`, w: w * value, h: h * value }));
      }
    },
    [resetJob, t],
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
      if (Math.max(w, h) * 4 > SAFE_OUTPUT_SIDE) {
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
        track("failure", { reason: "decode" });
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
      // Upload caps follow the contract the Worker sells (/api/pay/plan's
      // uploadMaxMb: 20 MB free, 100 MB Pro), so the entitlement a Pro
      // subscription buys is real at the file picker, not just on paper.
      const cap = proRef.current ? 100 * 1024 * 1024 : MAX_BYTES;
      if (chosen.size > cap) {
        setError(proRef.current ? t.errTooLargePro : t.errTooLarge);
        setPhase("error");
        return;
      }
      // The browser's decoder is the real arbiter of "supported format":
      // MIME strings vary in the wild ("", "application/octet-stream" from
      // generated or renamed files, "image/jpg" as the common JPEG alias),
      // so no type string is refused here — measure()'s createImageBitmap
      // decides, and only a file it cannot decode errors (P17: only what
      // truly cannot be done stops the job).
      setFile(chosen);
      setSourceUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(chosen);
      });
      pickToken.current += 1;
      void measure(chosen);
    },
    [reset, measure, t, pro],
  );

  // 8x belongs to the paid cloud lane (the pricing contract): a Pro
  // visitor's 8x job goes to the Worker's metered route and comes back as a
  // finished PNG. The quota, the not-connected state and the sign-in
  // requirement are the Worker's own answers, each shown beside the run
  // control that caused them.
  async function runCloudJob(jobFile: File) {
    setPhase("working");
    setError("");
    setErrorDetail("");
    setStage(t.stageCloud);
    setFraction(0.05);
    setEtaSeconds(null);
    setLane("cloud");
    try {
      if (jobFile.size > 10 * 1024 * 1024) {
        setError(t.errCloudTooLarge);
        setPhase("error");
        track("failure", { reason: "cloud_too_large", scale: 8 });
        return;
      }
      const bytes = new Uint8Array(await jobFile.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      const dataUri = `data:${jobFile.type || "image/png"};base64,${btoa(binary)}`;
      const res = await fetch("/api/upscale/cloud", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_base64: dataUri, scale: "8" }),
      });
      if (res.status === 401) {
        setError(t.errCloudSignIn);
        setPhase("error");
        track("failure", { reason: "cloud_auth", scale: 8 });
        return;
      }
      if (res.status === 429 || res.status === 403) {
        const body = (await res.json().catch(() => ({}))) as { allowance?: { limit?: number } };
        setError(formatMessage(t.errCloudLimit, { limit: body.allowance?.limit ?? 200 }));
        setPhase("error");
        track("failure", { reason: "cloud_limit", scale: 8 });
        return;
      }
      if (res.status === 503) {
        setError(t.errCloudNotConnected);
        setPhase("error");
        track("failure", { reason: "cloud_not_connected", scale: 8 });
        return;
      }
      if (!res.ok) throw new Error("cloud_failed");
      const payload = (await res.json()) as { image_base64: string; width: number; height: number; scale: number };
      const source = payload.image_base64.startsWith("data:") ? payload.image_base64 : `data:image/png;base64,${payload.image_base64}`;
      const blob = await (await fetch(source)).blob();
      const item: Done = {
        url: URL.createObjectURL(blob),
        name: `${jobFile.name.replace(/\.[a-z0-9]+$/i, "")}-8x.png`,
        bytes: blob.size,
        inW: srcW || 0,
        inH: srcH || 0,
        outW: payload.width,
        outH: payload.height,
        note: t.cloudNote,
      };
      setFraction(1);
      setDone(item);
      setBatch((prev) => (prev.some((b) => b.url === item.url) ? prev : [...prev, item]));
      setSplit(50);
      setPhase("success");
      if (!paidUseFired.current) {
        paidUseFired.current = true;
        track("first_paid_use", { scale: 8, lane: "cloud" });
      }
      track("result", { scale: 8, lane: "cloud" });
    } catch {
      setError(t.errGeneric);
      setPhase("error");
      track("failure", { reason: "cloud_exception", scale: 8 });
    }
  }

  async function runJob(jobFile: File, jobScale: number) {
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
        { params: { maxInputBytes: proRef.current ? 100 * 1024 * 1024 : MAX_BYTES, acceptMimeTypes: ACCEPT } },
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
        track("result", { scale: jobScale, reduced: Boolean(result.note) });
      } else {
        const detail = result.status === "error" ? result.detail ?? "" : "";
        if (detail === "memory") setError(formatMessage(t.errMemory, { scale: jobScale }));
        else if (detail === "model") setError(t.errModel);
        else setError(detail === "oversize" ? t.errTooLarge : detail === "format" || detail === "decode" ? t.errFormat : t.errGeneric);
        setEtaSeconds(null);
        setPhase("error");
        track("failure", { reason: detail || "error", scale: jobScale });
      }
    } catch {
      setError(t.errGeneric);
      setEtaSeconds(null);
      setPhase("error");
      track("failure", { reason: "exception", scale: jobScale });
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
      // The sample always demonstrates the browser lane (8x is the cloud
      // lane's job): at most 4x locally, whatever multiplier was picked.
      const jobScale = outputFits(scale, w, h) && scale <= 4 ? scale : outputFits(4, w, h) ? 4 : 2;
      scaleRef.current = jobScale;
      setScale(jobScale);
      await runJob(sample, jobScale);
    } catch {
      setError(t.errSampleFetch);
      setEtaSeconds(null);
      setPhase("error");
      track("failure", { reason: "sample_fetch" });
    }
  }

  // The one main action (P19): with an image, it runs the job on it; with
  // none, it enlarges the bundled sample photo instead of opening a chooser
  // or sitting grey — the click always reaches a result.
  async function run() {
    if (phase === "working") return;
    pressCount.current += 1;
    track("use", { press: pressCount.current, scale });
    if (!file) {
      setLane("browser");
      void runSample();
      return;
    }
    if (scale === 8) {
      if (!proRef.current) {
        // The 8x pick is the paid cloud lane: the press answers where the
        // visitor just picked — the limit card under the chips comes forward.
        document.getElementById("wb-scale8-limit")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        return;
      }
      // Pro's 8x job goes to the metered cloud lane (the pricing contract).
      void runCloudJob(file);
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
    pressCount.current += 1;
    track("use", { press: pressCount.current, scale, retry: true });
    if (!file) {
      setLane("browser");
      void runSample();
      return;
    }
    if (scale === 8 && proRef.current) {
      void runCloudJob(file);
      return;
    }
    void runJob(file, scale);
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
  const offerShowable = offerIsShowable(offer);

  return (
    <div className="tool ss-tool" data-capability="browser-upscale" data-operation="file-transform" data-state={phase}>
      {/* The hidden input sits outside the drop zone: once a file is picked
          the preview below replaces the drop zone, and the input must still
          exist for the next pick. Its value is left alone on purpose — the
          chosen file stays on the input (the proof of what the visitor
          gave), and "Remove image" clears it when they take the file back. */}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT.join(",")}
        hidden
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
              {/* The enlarged file downloads free at 2x and 4x, no watermark
                  (the pricing contract's free tier): every visitor takes their
                  own result away from this one control. */}
              <a
                className="download"
                href={done.url}
                download={done.name}
                data-tool-download="image"
                onClick={() => track("export", { scale, batch: batch.length })}
              >
                {t.downloadFree}
              </a>
              <button type="button" className="wb-quiet" onClick={resetJob}>
                {t.startOver}
              </button>
            </div>
            {!pro ? (
              // Trust beside the offer (conv-2026-12-12-trust-marks): the
              // methods the hosted checkout takes and the honest terms — no
              // counts, no reviews, no timers. Never covers the button.
              <p className="wb-trust">
                <span>{t.payMarks}</span>
                <span>{t.payTerms}</span>
                <span>{t.payRefund}</span>
              </p>
            ) : null}
            {offerShowable ? (
              <OfferCard moment="result" offer={offer} title={t.offerResultTitle} bullets={[t.proBullet1, t.proBullet2, t.proBullet3]} trust={`${t.payMarks} · ${t.payTerms}. ${t.payRefund}`} />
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
                      {t.downloadFree}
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
            {batchNote ? (
              // The free allowance met where it happens: the extra picked
              // files stay unpicked and the note beside the preview says the
              // free tool handles one image and what Pro adds (orq_r1n47kczk7).
              <div className="wb-batch-note" data-shipsite-paywall data-shipsite-moment="limit" data-shipsite-offer="pro">
                <p>{t.batchProNote}</p>
                <a className="choose" href="/api/pay/checkout?plan=pro" data-shipsite-cta data-shipsite-moment="limit" data-shipsite-offer="pro" data-product="pro">
                  {t.proCta}
                </a>
                <p className="wb-trust">
                  <span>{t.payMarks}</span>
                  <span>{t.payTerms}</span>
                  <span>{t.payRefund}</span>
                </p>
              </div>
            ) : null}
          </>
        ) : (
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
            <p className="drop-hint">{pro ? t.dropHintPro : t.dropHint}</p>
            <button type="button" className="choose" onClick={(event) => { event.stopPropagation(); inputRef.current?.click(); }}>
              {t.chooseImage}
            </button>
          </div>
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
              // 8x is the cloud lane: its chip is always operable (the cloud
              // engine owns the output size); the browser lane's chips follow
              // this device's measured canvas ceiling.
              const allowed = value === 8 || srcW === 0 || srcH === 0 || outputFits(value, srcW, srcH);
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
                  {value === 8 && !pro ? <em className="chip-pro">Pro</em> : null}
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
        {scale === 8 && !pro ? (
          // The 8x pick is the paid cloud lane: the kit's limit card stands
          // where the visitor just picked, with the free lane beside it.
          <LimitCard
            id="wb-scale8-limit"
            offer={offer}
            title={t.offerLimitTitle}
            limit={{ free: 4, paid: 8, unit: "x" }}
            formatValue={(value: number) => `${value}x`}
            freeLabel={t.limitFreeLabel}
            paidLabel={t.limitProLabel}
            workaround={t.offerLimitWorkaround}
            trust={`${t.payMarks} · ${t.payTerms}. ${t.payRefund}`}
          />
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

        {/* The Pro offer sits under the controls on desktop and stays beside
            the result on mobile, so result + offer stay close at both
            widths (memory: no page shift on run). */}
        {phase === "success" && !offerShowable ? (
          <div role="group" className="wb-notice" aria-label={t.proCardAria}>
            <p className="pro-kicker">{t.proCardKicker}</p>
            <p className="pro-line">{t.proCardLine}</p>
            <p className="pro-cta">
              <a className="uc-link" href="/api/pay/checkout?plan=pro" data-shipsite-checkout data-product="pro" data-shipsite-cta data-shipsite-moment="result" data-shipsite-offer="pro">{t.proCardCta}</a>
            </p>
            <p className="pro-terms">{t.proCardTerms}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
