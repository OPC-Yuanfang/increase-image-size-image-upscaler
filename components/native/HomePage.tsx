import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { SectionBody, Prose, WithLinks, type SectionsProps } from "./Sections";
import UpscaleTool from "./UpscaleTool";
import { Infinity as InfinityIcon, Zap, Wand2, Stamp, ShieldCheck, Unlock } from "lucide-react";
import type { NativeRouteProps } from "./registry";

// Why Choose (orq_r14ix4wx1l): one linear cobalt icon per advantage card,
// same icon-card style as the rest of the site.
const WHY_ICONS = [InfinityIcon, Zap, Wand2, Stamp, ShieldCheck, Unlock];

// Home: the tool is the first screen — headline, one lead sentence, then the
// working tool per the approved comp. Sections below answer the questions in
// the approved copy's order.
export default function HomePage({ content, config }: NativeRouteProps) {
  const heroSentences = (content.heroText ?? "").split(/(?<=\.)\s+/);
  const lede = heroSentences[0] ?? "";
  const heroRest = heroSentences.slice(1).join(" ");
  const sectionsProps: SectionsProps = { sections: content.sections ?? [] };
  const closingSection = content.sections?.find((s) => s.id === "closing");
  const ctaLabel = content.ctas?.[0]?.label ?? "Upscale an image now";
  const sections = (content.sections ?? []).filter((s) => s.id !== "closing");
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader config={config} />
      <main id="main">
        <section className="toolband" id="workbench" aria-label="Image upscaler">
          <div className="hero">
            <h1>{content.h1}</h1>
            <Prose text={lede} className="lead" />
          </div>
          <UpscaleTool language={config.language ?? "en"} />
        </section>
        {heroRest ? (
          <Prose text={heroRest} className="section-lede" />
        ) : null}
        {content.sections?.length ? (
          sections.map((section) => (
            <section
              key={section.id}
              className={section.id === "why-here" ? "section tinted" : "section"}
              id={section.id}
              aria-labelledby={`h-${section.id}`}
            >
              <h2 id={`h-${section.id}`}>{section.title}</h2>
              <SectionBody
                {...sectionsProps}
                single={section}
                iconCards={section.id === "why-here" ? WHY_ICONS : undefined}
                midFigure={
                  section.id === "how-to-use" ? (
                    <figure className="scale-figure">
                      <svg
                        viewBox="0 0 760 220"
                        role="img"
                        aria-label="One pass in the browser: the same pixels read back 8× larger, drawn from the tool's own readback values."
                      >
                        <g fill="none" style={{ stroke: "color-mix(in srgb, var(--muted) 45%, transparent)" }} strokeWidth="2">
                          {Array.from({ length: 16 }).map((_, i) => (
                            <rect key={`s${i}`} x={20 + (i % 4) * 26} y={40 + Math.floor(i / 4) * 26} width="26" height="26" rx="2" />
                          ))}
                          {Array.from({ length: 64 }).map((_, i) => (
                            <rect key={`b${i}`} x={330 + (i % 8) * 50} y={20 + Math.floor(i / 8) * 44} width="50" height="44" rx="3" style={{ stroke: "var(--line)" }} />
                          ))}
                        </g>
                        <path d="M250 100h56m0 0-14-10m14 10-14 10" style={{ stroke: "var(--accent)" }} strokeWidth="3" />
                        <text x="55" y="180" style={{ fill: "var(--muted)", fontFamily: "var(--mono)", fontVariantNumeric: "tabular-nums" }} fontSize="17">800 × 600</text>
                        <text x="270" y="70" style={{ fill: "var(--accent)" }} fontSize="20" fontWeight="700">×8</text>
                        <text x="500" y="212" style={{ fill: "var(--muted)", fontFamily: "var(--mono)", fontVariantNumeric: "tabular-nums" }} fontSize="17">6400 × 4800</text>
                      </svg>
                      <figcaption>One pass in the browser: the same pixels read back 8× larger.</figcaption>
                    </figure>
                  ) : section.id === "limits" ? (
                    <figure className="scale-figure">
                      <svg
                        viewBox="0 0 760 210"
                        role="img"
                        aria-label="Free plan limits beside the Pro cloud lane: 20 MB uploads and no monthly count in the browser; 30 MB uploads, batch runs and 200 cloud generations a month on Pro."
                      >
                        <text x="20" y="26" style={{ fill: "var(--text)" }} fontSize="18" fontWeight="600">Upload size</text>
                        <rect x="20" y="40" width="72" height="26" rx="4" style={{ fill: "color-mix(in srgb, var(--muted) 35%, transparent)" }} />
                        <text x="100" y="59" style={{ fill: "var(--muted)" }} fontSize="16">Free · 20 MB</text>
                        <rect x="20" y="76" width="360" height="26" rx="4" style={{ fill: "var(--accent)" }} />
                        <text x="390" y="95" style={{ fill: "var(--text)", fontFamily: "var(--mono)", fontVariantNumeric: "tabular-nums" }} fontSize="16">Pro · 30 MB</text>
                        <text x="20" y="140" style={{ fill: "var(--text)" }} fontSize="18" fontWeight="600">Cloud generations</text>
                        <rect x="20" y="152" width="216" height="26" rx="4" style={{ fill: "var(--accent)" }} />
                        <text x="246" y="171" style={{ fill: "var(--muted)", fontFamily: "var(--mono)", fontVariantNumeric: "tabular-nums" }} fontSize="16">Pro · 200 a month · batch up to 10 as a ZIP</text>
                      </svg>
                      <figcaption>The two lanes side by side: the browser lane has no monthly count; the cloud lane lifts the upload limit and adds a monthly generation allowance.</figcaption>
                    </figure>
                  ) : null
                }
              />
            </section>
          ))
        ) : null}
        {content.faq?.length ? (
          <section className="section" id="faq" aria-labelledby="h-faq">
            <h2 id="h-faq">Frequently asked questions</h2>
            <div className="table-wrap">
              <table className="size-table">
                <caption>What 2x, 4x and 8x do to a picture</caption>
                <thead>
                  <tr>
                    <th scope="col">Original</th>
                    <th scope="col">2x</th>
                    <th scope="col">4x</th>
                    <th scope="col">8x</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">800 × 600</th>
                    <td>1600 × 1200</td>
                    <td>3200 × 2400</td>
                    <td>6400 × 4800</td>
                  </tr>
                  <tr>
                    <th scope="row">500 × 400</th>
                    <td>1000 × 800</td>
                    <td>2000 × 1600</td>
                    <td>4000 × 3200</td>
                  </tr>
                  <tr>
                    <th scope="row">240 × 160</th>
                    <td>480 × 320</td>
                    <td>960 × 640</td>
                    <td>1920 × 1280</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="faq-list">
              {content.faq.map((item, i) => (
                <details key={i}>
                  <summary>{item.question}</summary>
                  <WithLinks text={item.answer} />
                </details>
              ))}
            </div>
          </section>
        ) : null}
        <section className="section closing" id={closingSection?.id}>
          <div className="closing-card">
            <h2>{closingSection?.title ?? ctaLabel}</h2>
            {closingSection?.body ? <p>{closingSection.body}</p> : null}
            <a href="#workbench" className="header-cta">
              {ctaLabel}
            </a>
            {content.dateModified ? (
              <p className="updated-note">
                Last updated{" "}
                <time dateTime={content.dateModified}>
                  {new Date(`${content.dateModified}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" })}
                </time>
              </p>
            ) : null}
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
