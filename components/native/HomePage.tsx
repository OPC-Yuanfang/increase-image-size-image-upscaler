import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { Cards, Closing, HeroTool, Points, Section, inline } from "@/components/Layout";
import UpscaleTool from "./UpscaleTool";
import { WithLinks } from "./Sections";
import type { NativeRouteProps } from "./registry";

// The home page (approved drawing): one compact h1 line, then the tool — the
// whole first screen, one bounded white workbench card — with the short
// answer right under it. Below: the tool's own section, the numbered how-to,
// the honest limits, the FAQ, and one closing action back to the tool.
// Nothing sits above the tool but the h1: no banner, no extra upload, no
// autoplay. The tool itself carries a bundled-sample path, so a visitor can
// watch a real enlargement land without choosing a file first.
export default function HomePage({ content, config }: NativeRouteProps) {
  const sections = content.sections ?? [];
  const faq = content.faq ?? [];
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <SiteHeader config={config} />
      <main id="main">
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          <UpscaleTool language={config.language || "en"} />
        </HeroTool>
        {sections.map((section) => (
          <Section
            key={section.id}
            // The tool's own anchor (#tool) belongs to the first screen; the
            // draft section about it renders without a duplicate id.
            id={section.id === "tool" ? undefined : section.id}
            title={section.title}
            lead={section.body}
            aside={
              section.id === "tool" ? (
                <figure className="pay-flow">
                  <svg
                    viewBox="0 0 720 170"
                    role="img"
                    aria-label="The same 800 by 600 pixel photo at three scales: 800 by 600 as given, 1600 by 1200 at 2x, 3200 by 2400 at 4x — enlarged on the device and saved as PNG or JPG."
                  >
                    <g fill="none" strokeWidth="2">
                      <rect x="16" y="70" width="40" height="30" rx="4" style={{ stroke: "var(--line)", fill: "var(--surface)" }} />
                      <rect x="150" y="52" width="80" height="60" rx="4" style={{ stroke: "var(--accent)", fill: "var(--surface)" }} />
                      <rect x="324" y="28" width="160" height="120" rx="4" style={{ stroke: "var(--accent)", strokeWidth: "2.5", fill: "var(--surface)" }} />
                      <path d="M60 85h82m0 0-10-7m10 7-10 7" style={{ stroke: "var(--muted)" }} strokeWidth="2" />
                      <path d="M234 88h82m0 0-10-7m10 7-10 7" style={{ stroke: "var(--accent)" }} strokeWidth="2.5" />
                      <path d="M492 88h74m0 0-10-7m10 7-10 7" style={{ stroke: "var(--muted)" }} strokeWidth="2" />
                      <rect x="574" y="66" width="132" height="44" rx="10" style={{ stroke: "var(--line)", strokeDasharray: "5 5", fill: "var(--surface)" }} />
                    </g>
                    <text x="36" y="118" textAnchor="middle" style={{ fill: "var(--muted)" }} fontFamily="var(--mono)" fontSize="12">800×600</text>
                    <text x="190" y="130" textAnchor="middle" style={{ fill: "var(--accent)" }} fontFamily="var(--mono)" fontSize="13">1600×1200 · 2x</text>
                    <text x="404" y="166" textAnchor="middle" style={{ fill: "var(--accent)" }} fontFamily="var(--mono)" fontSize="13">3200×2400 · 4x</text>
                    <text x="640" y="84" textAnchor="middle" style={{ fill: "var(--text)" }} fontSize="13" fontWeight="600">PNG or JPG</text>
                    <text x="640" y="101" textAnchor="middle" style={{ fill: "var(--muted)" }} fontSize="12">on your device</text>
                  </svg>
                  <figcaption>One photo, three scales: the pixels you give, then 2x and 4x — the model fills in edges and texture on your device, and the finished file saves as PNG or JPG.</figcaption>
                </figure>
              ) : undefined
            }
          >
            {section.steps?.length ? (
              <Points ordered items={section.steps.map((step) => ({ title: step.title, text: step.body }))} />
            ) : null}
            {section.items?.length ? (
              <Cards>
                {section.items.map((item, index) => (
                  <article className="ss-card" key={item.title ?? index}>
                    <h3>{item.title}</h3>
                    <p>{inline(item.body)}</p>
                  </article>
                ))}
              </Cards>
            ) : null}
          </Section>
        ))}
        {faq.length ? (
          <Section id="faq" title="Frequently asked questions">
            <div className="faq-list">
              {faq.map((entry) => (
                <details key={entry.question}>
                  <summary>{entry.question}</summary>
                  <WithLinks text={entry.answer} />
                </details>
              ))}
            </div>
          </Section>
        ) : null}
        <Closing
          id="start"
          title="Enlarge your image now"
          line="Pick a photo, choose 2x or 4x, and download the finished file — nothing leaves your device."
          action={
            <>
              <a className="ss-primary" href="#tool">Enlarge an image now</a>
              <span className="closing-links">
                {(content.ctas ?? []).map((cta) => (
                  <a key={cta.href} className="quiet-link" href={cta.href}>{cta.label}</a>
                ))}
              </span>
            </>
          }
        />
        {content.dateModified ? (
          <p className="updated-note">
            Last updated{" "}
            <time dateTime={content.dateModified}>
              {new Date(`${content.dateModified}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" })}
            </time>
          </p>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}