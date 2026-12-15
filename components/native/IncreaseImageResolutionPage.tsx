import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { SectionBody, Prose, WithLinks } from "./Sections";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "@/lib/content";

// The /increase-image-resolution/ guide: the approved copy rendered verbatim in
// the same family as /free-image-upscaler/ and /how-it-works/ — section blocks,
// the shared SectionBody and the faq-list accordion. Content only: no tool, no
// sign-in, no upload, no checkout. Its primary CTA leads to the home tool, the
// second to the free upscaler guide, and the related-guides block links back to
// both. The worked example shows the tool's own real before/after demo pair
// (the same files the home workbench uses for its sample run).
const DEMO_BEFORE = "/images/demo/sample-photo-before.jpg";
const DEMO_AFTER = "/images/demo/sample-photo-after.jpg";

function WorkedExampleFigure() {
  return (
    <figure className="demo-pair-figure">
      <div className="demo-pair">
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={DEMO_BEFORE} alt="Before: the original small photo, soft and low in detail" loading="lazy" />
          <figcaption>Before — the original file</figcaption>
        </figure>
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={DEMO_AFTER} alt="After: the same photo enlarged 2x by the tool's browser run" loading="lazy" />
          <figcaption>After — the tool's 2x output, shown at the same display size</figcaption>
        </figure>
      </div>
      <figcaption>
        A real run of the live browser tool on the sample photo, 2x, both sides
        shown at the same on-screen size so you judge sharpness, not dimensions.
      </figcaption>
    </figure>
  );
}

function GuideSectionBody({ section }: { section: PageSection }) {
  // The FAQ section renders as the family's accordion; every other section goes
  // through the shared SectionBody untouched.
  if (section.id === "faq" && section.items?.length) {
    return (
      <div className="faq-list">
        {section.items.map((item) => (
          <details key={item.title}>
            <summary>{item.title}</summary>
            <WithLinks text={item.body} />
          </details>
        ))}
      </div>
    );
  }
  const midFigure = section.id === "two-x-example" ? <WorkedExampleFigure /> : undefined;
  return <SectionBody sections={[section]} single={section} midFigure={midFigure} />;
}

export default function IncreaseImageResolutionPage({ content, config }: NativeRouteProps) {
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
            <GuideSectionBody section={section} />
          </section>
        ))}
        <section className="section" aria-labelledby="h-related-guides">
          <h2 id="h-related-guides">Related guides</h2>
          <p>
            To go hands-on, open the{" "}
            <a href="/free-image-upscaler/">free image upscaler</a> and run your own
            file — no account, nothing uploaded. For what the model actually
            changes to a picture, and why that beats plain stretching, read{" "}
            <a href="/how-it-works/">how image upscaling works</a>.
          </p>
        </section>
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
