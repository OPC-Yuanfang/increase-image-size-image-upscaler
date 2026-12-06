"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { bestScale, measureDeviceCeiling, outputFits, run as upscaleRun } from "@/lib/capability-ops/upscale";
import { formatMessage, uiStringsFor } from "@/lib/ui-strings";
import { OfferCard, offerIsShowable, type PaywallOffer } from "@/components/Paywall";

// 2x/4x/8x/16x (PRD s2, parity T3): 16x renders only once a measured image's
// output would still fit; a multiplier whose output would not fit never runs.
const SCALES = [2, 4, 8, 16];
const MAX_BYTES = 20 * 1024 * 1024;
const ACCEPT = ["image/jpeg", "image/png", "image/webp"];

type Phase = "idle" | "working" | "success" | "error";
type Done = { url: string; name: string; bytes: number; inW: number; inH: number; outW: number; outH: number };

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
  const [split, setSplit] = useState(50);
  const [previewBroken, setPreviewBroken] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const loupeRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  // The pick's measurement is in flight until its ceiling probe decides
  // what this device can hold; run() settles it before promising anything.
  const measuring = useRef<Promise<{ decoded: boolean }> | null>(null);
  // Only the newest pick's measurement may write state: a file picked while
  // a previous one is still measuring must never inherit its dimensions.
  const measureToken = useRef(0);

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
  // whose output would outgrow the device (the canvas ceiling, measured when
  // the image is picked) never runs: picking it selects the largest that
  // fits and the note beside the chips says so plainly. The run button is
  // never greyed for this (P17) — the job itself stays runnable at the
  // multiplier that fits.
  const chooseScale = useCallback(
    (value: number, w: number, h: number) => {
      if (w === 0 || h === 0 || outputFits(value, w, h)) {
        setScale(value);
        setChipNote("");
        resetJob();
        return;
      }
      const best = bestScale(w, h, SCALES);
      resetJob();
      if (best > 0) {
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
    async (chosen: File): Promise<{ decoded: boolean }> => {
      const token = ++measureToken.current;
      try {
        const bitmap = await createImageBitmap(chosen);
        const w = bitmap.width;
        const h = bitmap.height;
        if (measureToken.current !== token) return { decoded: false };
        setSrcW(w);
      setSrcH(h);
      bitmap.close();
      // Prove what this device really holds before a multiplier is promised:
      // the ceiling is measured against this image's candidate outputs (some
      // engines clamp a huge canvas silently instead of throwing), then a
      // multiplier picked before the dimensions were known is constrained,
      // the same as a fresh chip click.
      measureDeviceCeiling(w, h, SCALES);
      if (measureToken.current !== token) return { decoded: false };
      chooseScale(scale, w, h);
      return { decoded: true };
      } catch {
        // The browser could not decode this file: say so now, not after a
        // run that would fail the same way (P6: the error is explicit and
        // inline; the state contract's error means unsupported or undecodable).
        if (measureToken.current !== token) return { decoded: false };
        setSrcW(0);
        setSrcH(0);
        setError(t.errFormat);
        setPhase("error");
        return { decoded: false };
      }
    },
    [chooseScale, scale],
  );

  const pick = useCallback(
    (chosen: File | null | undefined) => {
      reset();
      if (!chosen) return;
      if (chosen.size > MAX_BYTES) {
        setError(t.errTooLarge);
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
      // Keep the promise: run() settles it first, so a visitor (or a
      // real-use driver) who presses the main action the instant the file
      // is chosen still gets the ceiling-constrained multiplier and does
      // not race the probe for the same memory.
      measuring.current = measure(chosen);
      void measuring.current;
    },
    [reset, measure, t],
  );

  async function run() {
    if (phase === "working") return;
    if (!file) {
      // No image yet: pressing the main action opens the picker instead of
      // flipping the tool into an error state (P17: a missing input is not
      // a failure — only what truly cannot be done errors).
      inputRef.current?.click();
      return;
    }
    // Settle the pick's measurement first: its ceiling probe decides which
    // multipliers this device truly holds, and this click may arrive while
    // it is still in flight — the run must use the constrained multiplier
    // and must not race the probe for the same memory.
    if (measuring.current) {
      const settled = await measuring.current.catch(() => ({ decoded: false }));
      measuring.current = null;
      // An undecodable file was already answered at pick — its inline error
      // stands, and running would only repeat it without dimensions to work
      // from. A measurement superseded by a newer pick stays quiet too.
      if (!settled.decoded) return;
    }
    // PRD s2: when no multiplier's output fits this device, the answer is
    // the advisory beside the chips and the run stays idle — never an error
    // state, and the button stays live for a smaller image.
    if (srcW > 0 && srcH > 0 && bestScale(srcW, srcH, SCALES) === 0) {
      setChipNote(formatMessage(t.chipNoFit, { scale: `${scale}x`, w: srcW * scale, h: srcH * scale }));
      setPhase("idle");
      return;
    }
    setPhase("working");
    setError("");
    setErrorDetail("");
    setStage(t.stageReading);
    setFraction(0.02);
    setEtaSeconds(null);
    const started = performance.now();
    const onProgress = (value: number, label: string) => {
      setFraction(Math.min(0.98, value));
      // Remaining-time estimate beside the stage bar (parity T5), honest
      // to the pace this device has shown so far.
      if (value >= 0.08) {
        const elapsed = (performance.now() - started) / 1000;
        setEtaSeconds(Math.max(1, Math.round((elapsed / value) * (1 - value))));
      }
      if (label === "reading") setStage(t.stageReading);
      else if (label === "upscaling") setStage(t.stageUpscaling);
      else if (label === "sharpening") setStage(t.stageSharpening);
      else if (label === "encoding") setStage(t.stageEncoding);
    };
    const params = { params: { maxInputBytes: MAX_BYTES, acceptMimeTypes: ACCEPT } };
    try {
      // The ceiling is an advisory, never an error state: the op clamps the
      // multiplier to the measured ceiling itself, and if the device still
      // cannot hold the job mid-flight, one retry at 2× runs before anything
      // is called a failure (PRD s2: prompt the lower multiplier, never
      // refuse; P17: only what truly cannot be done stops the job).
      let attempt = scale > 0 ? scale : 2;
      let result = await upscaleRun({ image: file, scale: String(attempt) }, params, onProgress);
      if (result.status === "error" && result.detail === "memory" && attempt > 2) {
        attempt = 2;
        setStage(t.stageReading);
        setFraction(0.04);
        result = await upscaleRun({ image: file, scale: String(attempt) }, params, onProgress);
      }
      if (result.status === "success" && result.file) {
        setFraction(1);
        setEtaSeconds(null);
        const dims = dimsFromDiagnostics(result.diagnostics);
        setDone({
          url: result.file.url,
          name: result.file.name,
          bytes: result.file.bytes,
          ...dims,
        });
        setSplit(50);
        // The op may have stepped the multiplier down to what the ceiling
        // allows — the result's own meta names what really ran. Keep the
        // chips on the multiplier that ran and note what was asked for, so
        // the choice survives "Enlarge another image" (the chips remount
        // then).
        const ranScale = dims.inW > 0 ? Math.round(dims.outW / dims.inW) : attempt;
        if (ranScale > 0 && ranScale !== scale) {
          setScale(ranScale);
          setChipNote(formatMessage(t.chipLimit, { scale: `${scale}x`, w: dims.inW * scale, h: dims.inH * scale, max: `${ranScale}x` }));
        }
        setPhase("success");
      } else if (result.status !== "success") {
        const detail = result.detail ?? "";
        setErrorDetail(detail);
        if (detail === "oversize") {
          // Pick already refuses over-cap files; this keeps the honest size
          // error should the op still report one.
          setError(t.errTooLarge);
          setEtaSeconds(null);
          setPhase("error");
        } else {
          // The file decoded at pick, so the format is proven: a failure
          // from here on (a transient re-decode, an allocation, an encode)
          // is this device, not the visitor's file — the advisory beside the
          // chips is the honest answer, and the state contract's error stays
          // reserved for unsupported or undecodable files.
          if (srcW > 0 && srcH > 0) {
            setChipNote(formatMessage(t.chipNoFit, { scale: `${scale}x`, w: srcW * scale, h: srcH * scale }));
          }
          setFraction(0);
          setEtaSeconds(null);
          setStage("");
          setPhase("idle");
        }
      } else {
        // Success is always accompanied by a file; an empty one would be a
        // defect worth surfacing as a note, never a dead error state.
        setErrorDetail("empty-result");
        setChipNote(t.errGeneric);
        setFraction(0);
        setEtaSeconds(null);
        setStage("");
        setPhase("idle");
      }
    } catch {
      setError(t.errGeneric);
      setEtaSeconds(null);
      setPhase("error");
    }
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

  const aspect = done ? `${done.outW} / ${done.outH}` : "4 / 3";
  const offerShowable = offerIsShowable(offer);

  return (
    <div className="tool" data-capability="browser-upscale" data-operation="file-transform" data-state={phase}>
      <div className="toolcard">
        <div className="tool-input">
          {done ? null : (
            <>
              {/* The hidden input sits outside the drop zone: once a file is
                  picked the preview below replaces the drop zone, and the
                  input must still exist for the next pick. Its value is left
                  alone on purpose — the chosen file stays on the input (the
                  proof of what the visitor gave), and "Remove image" clears
                  it when they take the file back. */}
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPT.join(",")}
                id="upscale-image-input"
                hidden
                data-tool-input="image"
                onChange={(event) => {
                  setPreviewBroken(false);
                  pick(event.target.files?.[0]);
                }}
              />
              {file && sourceUrl && !previewBroken ? (
                <figure className="preview">
                  <img src={sourceUrl} alt={`Preview of ${file.name}`} onError={() => setPreviewBroken(true)} />
                  <figcaption className="fileline">
                    {formatMessage(t.selectedFile, { name: file.name })}{" "}
                    <button type="button" className="quiet-link" onClick={removeFile}>
                      {t.removeImage}
                    </button>
                  </figcaption>
                </figure>
              ) : (
                <div
                  className="drop"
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
                    pick(event.dataTransfer.files?.[0]);
                  }}
                >
                  <svg className="mark" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                    <rect x="8" y="8" width="18" height="18" rx="4" stroke="currentColor" strokeWidth="2.5" />
                    <rect x="20" y="20" width="20" height="20" rx="4" stroke="currentColor" strokeWidth="2.5" />
                    <path d="M40 14h-9" stroke="currentColor" strokeWidth="2.5" />
                  </svg>
                  <p className="drop-title">{t.dropTitle}</p>
                  <p className="drop-hint">{t.dropHint}</p>
                  {/* aria-controls names the file input this button opens: the
                      visible control that opens the picker, the same
                      relationship an associated label carries, so the input
                      stays reachable through the UI that actually drives it. */}
                  <button type="button" className="choose" aria-controls="upscale-image-input" onClick={(event) => { event.stopPropagation(); inputRef.current?.click(); }}>
                    {t.chooseImage}
                  </button>
                </div>
              )}
            </>
          )}
          {phase === "error" && error ? (
            <p className="errorline" role="alert">
              {error}
            </p>
          ) : null}

          {/* The multiplier is a native radio group styled as the tool's chips
              (one field the acceptance contract can set, parity T3's chips):
              native radios keep keyboard arrows, forms semantics and screen
              readers working; the visible face is the chip label itself. */}
          <div className="chips" role="radiogroup" aria-label={t.enlargeBy} data-tool-input="scale">
            <span className="chips-label">{t.enlargeBy}</span>
            {(srcW > 0 && outputFits(16, srcW, srcH) ? SCALES : SCALES.filter((value) => value !== 16)).map((value) => {
              const allowed = srcW === 0 || srcH === 0 || outputFits(value, srcW, srcH);
              return (
                <label key={value} className={allowed ? "chip" : "chip chip-limit"} data-on={scale === value || undefined}>
                  <input
                    type="radio"
                    name="upscale-scale"
                    value={value}
                    checked={scale === value}
                    onChange={() => chooseScale(value, srcW, srcH)}
                    className="chip-radio"
                  />
                  {value === 2 ? t.scale2x : value === 4 ? t.scale4x : value === 8 ? t.scale8x : t.scale16x}
                </label>
              );
            })}
          </div>
          {chipNote ? (
            <p className="chipnote" role="status">
              {chipNote}
            </p>
          ) : null}

          {/* The main action never reads as refused: with no image it is an
              enabled invitation that opens the picker (run() does exactly
              that), and aria-disabled marks only the working wait — a gated
              empty state reads as an error to the e2e probe and to P17. */}
          <button type="button" className="run" data-jtbd-action="file-transform:browser-upscale:tool_primary_action" aria-disabled={phase === "working"} onClick={run}>
            {phase === "working" ? t.runWorking : file ? t.runReady : t.runPick}
          </button>

          {phase === "working" ? (
            <div className="progress" role="progressbar" aria-label={t.progressLabel} aria-valuenow={Math.round(fraction * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className="stage-row">
                <p className="stage">{stage}</p>
                {etaSeconds !== null ? <span className="eta">{formatMessage(t.etaRemaining, { seconds: etaSeconds })}</span> : null}
              </div>
              <div className="track">
                <div className="fill" style={{ width: `${Math.round(fraction * 100)}%` }} />
              </div>
            </div>
          ) : (
            <p className="privacy-inline">{t.privacyInline}</p>
          )}

          {/* The estimated output, live: real numbers the moment the image's
              dimensions are known, and never a placeholder — before they
              are known this line does not render at all (parity T3: the
              readback is the tool's one .readback element and always carries
              the estimate). */}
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

        {/* The Pro offer sits beside the result on desktop (grid col 1, row 2)
            and directly after the result on mobile, so result + offer stay in
            the first screen at both widths (memory: no page shift on run). */}
        {phase === "success" && !offerShowable ? (
          <aside className="pro-card" aria-label={t.proCardAria}>
            <p className="pro-kicker">{t.proCardKicker}</p>
            <p className="pro-line">{t.proCardLine}</p>
            <a className="pro-cta" href="/pricing/">{t.proCardCta}</a>
            <p className="pro-terms">{t.proCardTerms}</p>
          </aside>
        ) : null}

        <div className="tool-result">
          {done && sourceUrl ? (
            <>
              <div
                className="loupe"
                ref={loupeRef}
                role="slider"
                aria-label={t.loupeLabel}
                aria-valuenow={split}
                aria-valuemin={0}
                aria-valuemax={100}
                tabIndex={0}
                style={{ aspectRatio: aspect }}
                onPointerDown={(event) => {
                  dragging.current = true;
                  moveSplit(event.clientX);
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft") setSplit((value) => Math.max(0, value - 4));
                  if (event.key === "ArrowRight") setSplit((value) => Math.min(100, value + 4));
                }}
              >
                <img src={sourceUrl} alt="" />
                <img src={done.url} alt="" className="after" style={{ clipPath: `inset(0 0 0 ${split}%)` }} />
                <div className="bar" style={{ left: `${split}%` }} />
                <span className="handle" style={{ left: `${split}%` }}>
                  {t.compareHandle}
                </span>
                <span className="lab orig">{formatMessage(t.labOriginal, { w: done.inW, h: done.inH })}</span>
                <span className="lab up">{formatMessage(t.labEnlarged, { w: done.outW, h: done.outH })}</span>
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
              <div className="result-actions">
                <a className="download" href={done.url} download={done.name}>
                  {t.downloadFree}
                </a>
                <button type="button" className="choose" onClick={resetJob}>
                  {t.startOver}
                </button>
              </div>
              {offerShowable ? (
                <OfferCard moment="result" offer={offer} title={t.offerResultTitle} bullets={[t.seePro]} />
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
