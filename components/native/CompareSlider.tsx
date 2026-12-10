"use client";

import { useCallback, useRef, useState } from "react";

/** A draggable before/after comparison slider, the site's one signature
 * control: the "before" image is clipped from the left, the divider and the
 * round handle follow the split, and the pointer, keyboard and touch all
 * move it. Used in the hero's demo and in every use-case row, so the same
 * widget teaches the tool's promise everywhere it appears. */
export type CompareImage = { src: string; width: number; height: number };

export default function CompareSlider({
  before,
  after,
  note,
  alt,
  aspect,
}: {
  before: CompareImage;
  after: CompareImage;
  note: string;
  alt: string;
  /** CSS aspect-ratio of the stage, e.g. "16 / 10". Defaults to the pair's own shape. */
  aspect?: string;
}) {
  const [split, setSplit] = useState(50);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const moveTo = useCallback((clientX: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width === 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(Math.min(100, Math.max(0, pct)));
  }, []);

  function onPointerDown(event: React.PointerEvent) {
    dragging.current = true;
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    moveTo(event.clientX);
  }

  function onPointerMove(event: React.PointerEvent) {
    if (dragging.current) moveTo(event.clientX);
  }

  function stopDrag() {
    dragging.current = false;
  }

  function onKey(event: React.KeyboardEvent) {
    if (event.key === "ArrowLeft") setSplit((s) => Math.max(0, s - 5));
    else if (event.key === "ArrowRight") setSplit((s) => Math.min(100, s + 5));
    else return;
    event.preventDefault();
  }

  return (
    <figure className="compare">
      <div
        ref={stageRef}
        className="wb-canvas"
        role="slider"
        tabIndex={0}
        aria-label={alt}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(split)}
        aria-valuetext={`${Math.round(split)}% before shown`}
        style={{ aspectRatio: aspect ?? `${before.width} / ${before.height}` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        onPointerLeave={stopDrag}
        onKeyDown={onKey}
      >
        <img className="wb-after" src={after.src} alt="" width={after.width} height={after.height} loading="lazy" />
        <img className="wb-before" src={before.src} alt="" width={before.width} height={before.height} loading="lazy" style={{ ["--split" as string]: `${split}%` }} />
        <span className="wb-divider" style={{ ["--split" as string]: `${split}%` }} aria-hidden="true" />
        <span className="wb-handle" style={{ ["--split" as string]: `${split}%` }} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 7-5 5 5 5M15 7l5 5-5 5" />
          </svg>
        </span>
        <span className="wb-pill wb-pill-b">Before</span>
        <span className="wb-pill wb-pill-a">After</span>
      </div>
      <figcaption className="uc-note">{note}</figcaption>
    </figure>
  );
}
