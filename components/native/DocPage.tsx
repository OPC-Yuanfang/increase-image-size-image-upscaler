// The legal documents' shared skeleton: a quiet reading column on the page
// ground. Each document page (Privacy, Terms, Refund, Cookies) composes this
// with its own approved copy — one prose column, the document's sections in
// the copy's order, the contact CTA as quiet links. The chrome is shared; the
// document itself is the page.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { SectionBody, Prose, type SectionsProps } from "./Sections";
import type { NativeRouteProps } from "./registry";

export default function DocPage({ content, config }: NativeRouteProps) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader config={config} />
      <main id="main">
        <article className="doc">
          <h1>{content.h1}</h1>
          <Prose text={content.heroText ?? ""} />
          {content.ctas?.length ? (
            <p className="doc-ctas">
              {content.ctas.map((cta) => (
                <a key={cta.href} href={cta.href} className="doc-link">
                  {cta.label}
                </a>
              ))}
            </p>
          ) : null}
          {(content.sections ?? []).map((section) => (
            <section key={section.id} id={section.id} className="doc-section">
              <h2>{section.title}</h2>
              <SectionBody sections={content.sections ?? []} single={section} />
            </section>
          ))}
          {content.dateModified ? (
            <p className="updated-note">
              Last updated{" "}
              <time dateTime={content.dateModified}>
                {new Date(`${content.dateModified}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" })}
              </time>
            </p>
          ) : null}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
