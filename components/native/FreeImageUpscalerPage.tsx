import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { SectionBody, Prose, WithLinks } from "./Sections";
import type { NativeRouteProps } from "./registry";

// The /free-image-upscaler/ guide: the approved copy rendered verbatim in the
// site's own section family — the pricing page's layout (section blocks, the
// shared SectionBody, the faq-list) and the route's two CTAs as the site's
// action links. The guide carries no tool of its own: its primary CTA leads to
// the home tool, the second to the pricing page. No sign-in, no checkout.

export default function FreeImageUpscalerPage({ content, config }: NativeRouteProps) {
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
            <h2 id={`h-${section.id}`}>{section.title}</h2>
            <SectionBody {...sectionsProps} single={section} />
          </section>
        ))}
        <section className="section" aria-labelledby="h-related-guide">
          <h2 id="h-related-guide">Related guide</h2>
          <p className="related-guide">
            For the method behind these steps — what the AI actually changes when it
            enlarges a picture, and why it beats plain stretching — read{" "}
            <a href="/how-it-works/">how image upscaling works</a>. For the
            wider how-to — picking files, choosing a factor and what resolution
            you can honestly gain — the{" "}
            <a href="/increase-image-resolution/">
              how to increase image resolution
            </a>{" "}
            guide walks through it step by step. And when the picture comes
            from an AI generator headed for a blog, the{" "}
            <a href="/ai-blog-post-image-generator/">
              AI blog post images
            </a>{" "}
            guide maps the sizes blog layouts actually need.
          </p>
        </section>
        {content.faq?.length ? (
          <section className="section" aria-labelledby="h-faq">
            <h2 id="h-faq">Questions about the free upscaler</h2>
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
