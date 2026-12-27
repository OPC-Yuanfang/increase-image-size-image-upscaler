import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { SectionBody, Prose } from "./Sections";
import type { NativeRouteProps } from "./registry";

// The /ai-baby-god-image-generator/ page: the approved copy rendered verbatim
// in the same family as /free-image-upscaler/ and /how-it-works/ — the shared
// header, footer, type and section components (SectionBody), the route's two
// CTAs as the site's action links. Content only: no tool, no sign-in, no
// upload, no checkout. Its primary CTA leads to the home tool, the second to
// the how-it-works guide, and the related-guides block links back to
// /free-image-upscaler/ and /how-it-works/; the copy's own body text already
// links to all three where the reader needs them.

export default function BabyGodImagePage({ route, content, config }: NativeRouteProps) {
  const sections = content.sections ?? [];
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
            <h2 id={`h-${section.id}`}>{section.title}</h2>
            <SectionBody sections={sections} single={section} />
          </section>
        ))}
        <section className="section" aria-labelledby="h-related-guides">
          <h2 id="h-related-guides">Related guides</h2>
          <p>
            For enlarging any kind of picture — not just a divine-style portrait —
            the <a href="/free-image-upscaler/">free image upscaler</a> guide covers
            the whole browser flow, and{" "}
            <a href="/how-it-works/">how image upscaling works</a> explains the
            method behind the result. For the same workflow from the other
            side — any generator's output made blog-ready — the{" "}
            <a href="/ai-blog-post-image-generator/">
              AI blog post images
            </a>{" "}
            guide walks through it.
          </p>
        </section>
        {(content.dateModified ?? route.lastModified) ? (
          <p className="updated-note">
            Last updated{" "}
            <time dateTime={content.dateModified ?? route.lastModified}>
              {new Date(`${(content.dateModified ?? route.lastModified)!}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" })}
            </time>
          </p>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
