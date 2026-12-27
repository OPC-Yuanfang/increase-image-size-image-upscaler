import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { SectionBody, Prose, WithLinks } from "./Sections";
import type { NativeRouteProps } from "./registry";

// The /ai-blog-post-image-generator/ guide: the approved copy rendered
// verbatim in the same family as /free-image-upscaler/ and
// /ai-baby-god-image-generator/ — the shared header, footer, type and section
// components (SectionBody), the route's two CTAs as the site's action links,
// and the faq-list accordion. Content only: no tool, no sign-in, no upload,
// no checkout. The copy's own body links to the home tool, the pricing page
// and both sibling guides where the reader needs them; the related-guides
// block carries the same two sibling links explicitly. The last-updated note
// falls back to the route's own lastModified date when the content file has
// none, so the page always shows when its words were written.

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default function AiBlogPostImagePage({ route, content, config }: NativeRouteProps) {
  const sections = content.sections ?? [];
  const sectionsProps = { sections };
  const ctas = content.ctas ?? [];
  const primaryHref = ctas.find((cta) => cta.primary)?.href;
  const updated = content.dateModified ?? route.lastModified;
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
            <h2 id={`h-${section.id}`}>{section.title}</h2>
            <SectionBody {...sectionsProps} single={section} />
          </section>
        ))}
        <section className="section" aria-labelledby="h-related-guides">
          <h2 id="h-related-guides">Related guides</h2>
          <p className="related-guide">
            For the tool itself — upload, scale picker and the before-and-after
            comparison on any picture, not just a generator's output — the{" "}
            <a href="/free-image-upscaler/">free image upscaler</a> guide covers
            the whole browser flow. For the generator side of the same workflow,{" "}
            <a href="/ai-baby-god-image-generator/">AI baby god images</a> shows
            the generate-elsewhere, enlarge-here pattern end to end.
          </p>
        </section>
        {content.faq?.length ? (
          <section className="section" aria-labelledby="h-faq">
            <h2 id="h-faq">Questions about blog images</h2>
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
        {updated ? (
          <p className="updated-note">
            Last updated{" "}
            <time dateTime={updated}>{formatDate(updated)}</time>
          </p>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
