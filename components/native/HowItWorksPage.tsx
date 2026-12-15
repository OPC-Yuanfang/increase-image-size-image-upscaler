import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { SectionBody, Prose, WithLinks } from "./Sections";
import type { NativeRouteProps } from "./registry";

// The /how-it-works/ guide: the approved copy rendered verbatim in the same
// family as /free-image-upscaler/ — section blocks, the shared SectionBody and
// the faq-list accordion. Content only: no tool, no sign-in, no checkout. Its
// first CTA leads to the home tool (hands-on proof for the claims on this
// page), the second to the free upscaler guide.
// Frozen anchors the page's readers and re-checks jump to: a section may be
// known under its frozen name while the rendered id keeps its own. The alias
// sits at the top of the section so a jump lands on the section itself; the
// section's own id and every existing link to it stay as they are.
const ANCHOR_ALIASES: Record<string, string> = {
  "what-a-factor-changes": "which-factor",
  "try-it-in-the-browser": "try-it-now",
  "three-routes": "when-cloud-is-better",
};

export default function HowItWorksPage({ content, config }: NativeRouteProps) {
  const sections = content.sections ?? [];
  const sectionsProps = { sections };
  const ctas = content.ctas ?? [];
  const primaryHref = ctas.find((cta) => cta.primary)?.href;
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader config={config} />
      <main id="main" className="page">
        <section className="section">
          <h1>{content.h1}</h1>
          <Prose text={content.heroText ?? ""} className="lede" />
          {ctas.length ? (
            <div className="result-actions">
              {ctas.map((cta) => (
                <a key={cta.href} href={cta.href} className={cta.href === primaryHref ? "download" : "choose"}>
                  {cta.label}
                </a>
              ))}
            </div>
          ) : null}
        </section>
        {sections.map((section) => (
          <section key={section.id} className="section" id={section.id} aria-labelledby={`h-${section.id}`}>
            {ANCHOR_ALIASES[section.id] ? <span id={ANCHOR_ALIASES[section.id]} aria-hidden="true" /> : null}
            <h2 id={`h-${section.id}`}>{section.title}</h2>
            <SectionBody {...sectionsProps} single={section} />
          </section>
        ))}
        <section className="section" aria-labelledby="h-related-guide">
          <h2 id="h-related-guide">Related guide</h2>
          <p>
            To put the method to work on your own files — choosing the right
            factor, checking what you actually gain and saving the result — the{" "}
            <a href="/increase-image-resolution/">
              how to increase image resolution
            </a>{" "}
            guide takes you through each step, and the{" "}
            <a href="/free-image-upscaler/">free image upscaler</a> is the tool
            itself.
          </p>
        </section>
        {content.faq?.length ? (
          <section className="section" aria-labelledby="h-faq">
            <h2 id="h-faq">Questions about how upscaling works</h2>
            <div className="faq-list">
              {content.faq.map((item) => (
                <details key={item.question}>
                  <summary>{item.question}</summary>
                  <WithLinks text={item.answer} />
                </details>
              ))}
            </div>
          </section>
        ) : null}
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
