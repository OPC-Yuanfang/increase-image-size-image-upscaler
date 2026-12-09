import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { SectionBody, Prose, WithLinks } from "./Sections";
import type { NativeRouteProps } from "./registry";

// The /anime-image-upscaler/ guide: the approved copy rendered verbatim in
// the site's own section family — the same layout the pricing page and the
// free-upscaler guide use (section blocks, the shared SectionBody, the
// faq-list) and the route's two CTAs as the site's action links. The guide
// carries no tool of its own: its primary CTA leads to the home tool, the
// second to the existing pricing page. This is a content page in the same
// family as /free-image-upscaler/ — free use stays on the visitor's device
// and no account is involved anywhere on it.

export default function AnimeImageUpscalerPage({ content, config }: NativeRouteProps) {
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
        {content.faq?.length ? (
          <section className="section" aria-labelledby="h-faq">
            <h2 id="h-faq">Questions about upscaling anime images</h2>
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
      </main>
      <SiteFooter config={config} />
    </>
  );
}
