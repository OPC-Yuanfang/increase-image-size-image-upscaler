"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { run as upscaleRun } from "@/lib/capability-ops/upscale";
import { formatMessage, uiStringsFor } from "@/lib/ui-strings";
import { OfferCard, offerIsShowable, type PaywallOffer } from "@/components/Paywall";

const SCALES = [2, 4, 8];
const MAX_BYTES = 20 * 1024 * 1024;
const ACCEPT = ["image/jpeg", "image/png", "image/webp"];

type Phase = "idle" | "working" | "result" | "error";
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

export default function UpscaleTool({ language, offer }: { language: string; offer?: PaywallOffer }) {
  const t = uiStringsFor(language);
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [scale, setScale] = useState(2);
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState("");
  const [fraction, setFraction] = useState(0);
  const [error, setError] = useState("");
  const [errorDetail, setErrorDetail] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [split, setSplit] = useState(50);
  const inputRef = useRef<HTMLInputElement>(null);
  const loupeRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const reset = useCallback(() => {
    setPhase("idle");
    setDone(null);
    setError("");
    setErrorDetail("");
    setFraction(0);
  }, []);

  const pick = useCallback(
    (chosen: File | null | undefined) => {
      reset();
      if (!chosen) return;
      if (chosen.size > MAX_BYTES) {
        setError(t.errTooLarge);
        setPhase("error");
        return;
      }
      if (chosen.type && !ACCEPT.includes(chosen.type)) {
        setError(t.errFormat);
        setPhase("error");
        return;
      }
      setFile(chosen);
      setSourceUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(chosen);
      });
    },
    [reset, t],
  );

  async function run() {
    if (phase === "working") return;
    if (!file) {
      setError(t.runNotReady);
      setPhase("error");
      return;
    }
    setPhase("working");
    setError("");
    setErrorDetail("");
    setStage(t.stageReading);
    setFraction(0.02);
    try {
      const result = await upscaleRun(
        { image: file, scale: String(scale) },
        { params: { maxInputBytes: MAX_BYTES, acceptMimeTypes: ACCEPT } },
        (value, label) => {
          setFraction(Math.min(0.98, value));
          if (label === "reading") setStage(t.stageReading);
          else if (label === "upscaling") setStage(t.stageUpscaling);
          else if (label === "sharpening") setStage(t.stageSharpening);
          else if (label === "encoding") setStage(t.stageEncoding);
        },
      );
      if (result.status === "success" && result.file) {
        setFraction(1);
        setDone({
          url: result.file.url,
          name: result.file.name,
          bytes: result.file.bytes,
          ...dimsFromDiagnostics(result.diagnostics),
        });
        setSplit(50);
        setPhase("result");
      } else {
        const detail = result.status === "error" ? result.detail ?? "" : "";
        if (detail === "memory") setError(formatMessage(t.errMemory, { scale }));
        else setError(detail === "oversize" ? t.errTooLarge : detail === "format" ? t.errFormat : t.errGeneric);
        setPhase("error");
      }
    } catch {
      setError(t.errGeneric);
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

  const dims = done ? `${done.outW} × ${done.outH}` : "";
  const ready = file !== null && phase !== "working";
  const aspect = done ? `${done.outW} / ${done.outH}` : "4 / 3";

  return (
    <div
      className="tool"
      data-capability="browser-upscale"
      data-operation="file-transform"
      data-state={phase === "result" ? "result" : phase === "working" ? "working" : "idle"}
    >
      <div className="toolcard">
        <div className="tool-input">
          {done ? null : (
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
              <button type="button" className="choose" onClick={(event) => { event.stopPropagation(); inputRef.current?.click(); }}>
                {t.chooseImage}
              </button>
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPT.join(",")}
                hidden
                onChange={(event) => pick(event.target.files?.[0])}
              />
            </div>
          )}
          {file && phase !== "result" ? (
            <p className="readback">
              {formatMessage(t.selectedFile, { name: file.name })}{" "}
              <button type="button" className="quiet-link" onClick={() => { pick(null); setFile(null); }}>
                {t.removeImage}
              </button>
            </p>
          ) : null}
          {phase === "error" && error ? (
            <p className="errorline" role="alert">
              {error}
            </p>
          ) : null}

          <div className="chips" role="group" aria-label={t.enlargeBy}>
            <span className="chips-label">{t.enlargeBy}</span>
            {SCALES.map((value) => (
              <button
                key={value}
                type="button"
                className="chip"
                aria-pressed={scale === value}
                onClick={() => {
                  setScale(value);
                  reset();
                }}
              >
                {value === 2 ? t.scale2x : value === 4 ? t.scale4x : t.scale8x}
              </button>
            ))}
          </div>

          <button type="button" className="run" data-jtbd-action="file-transform:browser-upscale:tool_primary_action" aria-disabled={!ready} onClick={run}>
            {phase === "working" ? t.runWorking : ready ? t.runReady : t.runNotReady}
          </button>

          {phase === "working" ? (
            <div className="progress" role="progressbar" aria-label={t.progressLabel} aria-valuenow={Math.round(fraction * 100)} aria-valuemin={0} aria-valuemax={100}>
              <p className="stage">{stage}</p>
              <div className="track">
                <div className="fill" style={{ width: `${Math.round(fraction * 100)}%` }} />
              </div>
            </div>
          ) : (
            <p className="privacy-inline">{t.privacyInline}</p>
          )}

          {file && phase !== "result" ? (
            <p className="readback" aria-live="polite">
              {formatMessage(t.readback, { inW: "…", inH: "…", outW: "…", outH: "…" })}
            </p>
          ) : null}
        </div>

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
              <p className="resultmeta">
                {formatMessage(t.resultMeta, {
                  w: done.outW,
                  h: done.outH,
                  mb: (done.bytes / (1024 * 1024)).toFixed(1),
                })}
              </p>
              <div className="result-actions">
                <a className="download" href={done.url} download={done.name}>
                  {t.downloadFree}
                </a>
                <button type="button" className="choose" onClick={reset}>
                  {t.startOver}
                </button>
              </div>
              {offerIsShowable(offer) ? (
                <OfferCard moment="result" offer={offer} title={t.offerResultTitle} bullets={[t.seePro]} />
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
