import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { Cards, Closing, Faq, HeroTool, Points, Section, inline } from "@/components/Layout";
import UpscaleTool from "./UpscaleTool";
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
            <Faq items={faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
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
      </main>
      <SiteFooter config={config} />
    </>
  );
}
