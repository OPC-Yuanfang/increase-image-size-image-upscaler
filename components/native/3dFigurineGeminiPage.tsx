import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { SectionBody, Prose, WithLinks } from "./Sections";
import type { NativeRouteProps } from "./registry";

// The /3d-figurine-gemini-ai-image-generator-free/ guide: the page's own copy
// rendered in the same family as /ai-blog-post-image-generator/ — shared
// header, footer, type and section components, the route's CTAs as the site's
// action links, and the faq-list accordion. Content only: no tool, no
// generation, no sign-in, no upload, no checkout. The copy is honest that
// nothing is generated here — the page explains the Gemini prompt workflow and
// hands the enlargement step to the site's own free upscaler. The related-
// guides block carries the hub and both sibling links explicitly. The
// last-updated note falls back to the route's lastModified when the content
// file has no date.

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default function ThreeDFigurineGeminiPage({ route, content, config }: NativeRouteProps) {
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
            The enlargement step itself runs in the{" "}
            <a href="/">upscaler on the home page</a> — upload, scale picker
            and the before-and-after comparison, free with no sign-up. The{" "}
            <a href="/free-image-upscaler/">free image upscaler guide</a>{" "}
            details the whole browser flow, and the{" "}
            <a href="/ai-blog-post-image-generator/">AI blog post images</a>{" "}
            guide applies the same generate-elsewhere, enlarge-here pattern to
            blog layouts.
          </p>
        </section>
        {content.faq?.length ? (
          <section className="section" aria-labelledby="h-faq">
            <h2 id="h-faq">Questions people ask about the 3D figurine trend</h2>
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
