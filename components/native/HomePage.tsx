import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { SectionBody, Prose, WithLinks, type SectionsProps } from "./Sections";
import UpscaleTool from "./UpscaleTool";
import type { NativeRouteProps } from "./registry";

// Home: the tool is the first screen — headline, one lead sentence, then the
// working tool per the approved comp. Sections below answer the questions in
// the approved copy's order.
export default function HomePage({ content, config }: NativeRouteProps) {
  const heroSentences = (content.heroText ?? "").split(/(?<=\.)\s+/);
  const lede = heroSentences[0] ?? "";
  const heroRest = heroSentences.slice(1).join(" ");
  const sectionsProps: SectionsProps = { sections: content.sections ?? [] };
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader config={config} />
      <main id="main">
        <section className="toolband" id="tool" aria-label="Image upscaler">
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
          content.sections.map((section) => (
            <section key={section.id} className="section" id={section.id} aria-labelledby={`h-${section.id}`}>
              <h2 id={`h-${section.id}`}>{section.title}</h2>
              <SectionBody
                {...sectionsProps}
                single={section}
                midFigure={
                  section.id === "how-to-use" ? (
                    <figure className="scale-figure">
                      <svg
                        viewBox="0 0 760 220"
                        role="img"
                        aria-label="One pass in the browser: the same pixels read back 8× larger, drawn from the tool's own readback values."
                      >
                        <g fill="none" stroke="#6f95a6" strokeWidth="2">
                          {Array.from({ length: 16 }).map((_, i) => (
                            <rect key={`s${i}`} x={20 + (i % 4) * 26} y={40 + Math.floor(i / 4) * 26} width="26" height="26" rx="2" />
                          ))}
                          {Array.from({ length: 64 }).map((_, i) => (
                            <rect key={`b${i}`} x={330 + (i % 8) * 50} y={20 + Math.floor(i / 8) * 44} width="50" height="44" rx="3" stroke="#8fb3c2" />
                          ))}
                        </g>
                        <path d="M250 100h56m0 0-14-10m14 10-14 10" stroke="#ffc258" strokeWidth="3" />
                        <text x="55" y="180" fill="#a9c3c6" fontSize="17" fontFamily="Inter,sans-serif">800 × 600</text>
                        <text x="270" y="70" fill="#ffc258" fontSize="20" fontFamily="'Hanken Grotesk',sans-serif">×8</text>
                        <text x="500" y="212" fill="#a9c3c6" fontSize="17" fontFamily="Inter,sans-serif">6400 × 4800</text>
                      </svg>
                      <figcaption>One pass in the browser: the same pixels read back 8× larger.</figcaption>
                    </figure>
                  ) : section.id === "limits" ? (
                    <figure className="scale-figure">
                      <svg
                        viewBox="0 0 760 210"
                        role="img"
                        aria-label="Free plan limits beside the Pro cloud lane: 20 MB uploads and no monthly count in the browser; 100 MB uploads, 4000 by 4000 output and 120 cloud generations a month on Pro."
                      >
                        <text x="20" y="26" fill="#eaf2f4" fontSize="18" fontFamily="'Hanken Grotesk',sans-serif">Upload size</text>
                        <rect x="20" y="40" width="72" height="26" rx="4" fill="#2c5163" />
                        <text x="100" y="59" fill="#a9c3c6" fontSize="16" fontFamily="Inter,sans-serif">Free · 20 MB</text>
                        <rect x="20" y="76" width="360" height="26" rx="4" fill="#ffc258" />
                        <text x="390" y="95" fill="#eaf2f4" fontSize="16" fontFamily="Inter,sans-serif">Pro · 100 MB</text>
                        <text x="20" y="140" fill="#eaf2f4" fontSize="18" fontFamily="'Hanken Grotesk',sans-serif">Cloud generations</text>
                        <rect x="20" y="152" width="216" height="26" rx="4" fill="#ffc258" />
                        <text x="246" y="171" fill="#a9c3c6" fontSize="16" fontFamily="Inter,sans-serif">Pro · 120 a month · output up to 4000 × 4000</text>
                      </svg>
                      <figcaption>The two lanes side by side: the browser lane has no monthly count; the cloud lane lifts the upload and output limits.</figcaption>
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
        <section className="section closing">
          <h2>{content.ctas?.[0]?.label ?? "Upscale an image now"}</h2>
          <p>
            <a href="#tool" className="run-link">
              {content.ctas?.[0]?.label ?? "Upscale an image now"}
            </a>
          </p>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
