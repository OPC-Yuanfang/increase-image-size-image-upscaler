// Pricing — the conventional scannable pricing page: two plans side by side
// with a monthly/annual billing toggle on Pro, the recommended one marked,
// one comparison table, FAQ below. The annual plan is shown by the toggle,
// never as a third card.
// The site launches free first: paid plans are shown as "Coming soon" with
// nothing to buy today. Checkout links come back when payments connect.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import { WithLinks, Prose } from "./Sections";
import { CheckoutNotice } from "./CheckoutNotice";
import PlanCards from "./PlanCards";

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  void route;
  const plans = content.sections.find((s) => s.id === "plans");
  const comparison = content.sections.find((s) => s.id === "comparison");
  const trust = content.sections.find((s) => s.id === "trust");

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <SiteHeader config={config} />
      <main id="main" className="page">
        <section className="section" id={plans?.id} aria-labelledby={`h-${plans?.id ?? "plans"}`}>
          <h1>{content.h1}</h1>
          <Prose text={content.heroText ?? ""} className="lede" />
          <CheckoutNotice />

          <PlanCards language={config.language ?? "en"} />
        </section>

        {comparison?.table ? (
          <section className="section" id={comparison.id} aria-labelledby={`h-${comparison.id}`}>
            <h2 id={`h-${comparison.id}`}>{comparison.title}</h2>
            {comparison.body ? <p className="lede">{comparison.body}</p> : null}
            <div className="table-wrap">
            <table className="data-table">
              <caption>{comparison.table.caption}</caption>
              <thead>
                <tr>
                  <th scope="col">What differs</th>
                  {comparison.table.columns.map((col) => (
                    <th key={col} scope="col">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparison.table.rows.map((row) => (
                  <tr key={row.cells.join("|")}>
                    <th scope="row">{row.cells[0]}</th>
                    {row.cells.slice(1).map((cell) => (
                      <td key={cell}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            {comparison.table.lastCheckedAt ? (
              <p className="lede">
                Compared <time dateTime={comparison.table.lastCheckedAt}>{comparison.table.lastCheckedAt}</time>.
              </p>
            ) : null}
          </section>
        ) : null}

        {trust ? (
          <section className="section" id={trust.id} aria-labelledby={`h-${trust.id}`}>
            <h2 id={`h-${trust.id}`}>{trust.title}</h2>
            <p className="lede">{trust.body}</p>
          </section>
        ) : null}

        {plans ? (
          <section className="section prose" aria-labelledby={`h-${plans.id}`}>
            <h2 id={`h-${plans.id}`}>{plans.title}</h2>
            {plans.items?.map((item) => (
              <div key={item.title} className="item-card">
                <h3>{item.title}</h3>
                <WithLinks text={item.body} />
              </div>
            ))}
          </section>
        ) : null}

        {content.faq?.length ? (
          <section className="section" aria-labelledby="h-faq">
            <h2 id="h-faq">Questions about the plans</h2>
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

        <section className="section" aria-labelledby="h-related">
          <h2 id="h-related">Related pages</h2>
          <p>
            Not sure you need a plan yet? Start with the <a href="/free-image-upscaler/">free image upscaler</a> — free
            use needs no account — or read the <a href="/anime-image-upscaler/">anime image upscaler guide</a> if your
            images are line art.
          </p>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
