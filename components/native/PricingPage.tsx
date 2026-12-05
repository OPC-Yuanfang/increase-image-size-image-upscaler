// Pricing — the conventional scannable pricing page: three plans side by
// side, the recommended one marked, one comparison table, FAQ below.
// The entry offer ($7 first month) leads on the Pro card; both checkout
// links (monthly and yearly) live in the page's HTML.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import { WithLinks, Prose } from "./Sections";
import { CheckoutNotice } from "./CheckoutNotice";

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

          <div className="plangrid">
            {/* Free */}
            <article className="plan">
              <h2 className="plan-name">Free</h2>
              <p className="plan-price">
                $0 <small>forever</small>
              </p>
              <p className="plan-terms">No sign-up, no monthly count.</p>
              <ul>
                <li>2x, 4x and 8x enlargement in your browser</li>
                <li>Files up to 20MB</li>
                <li>No watermark</li>
                <li>Before-and-after comparison, free download</li>
              </ul>
              <a className="cta quiet" href="/">Open the upscaler</a>
            </article>

            {/* Pro monthly — the entry offer leads */}
            <article className="plan featured">
              <h2 className="plan-name">Pro</h2>
              <p className="plan-price">
                $7 <small>first month</small>
              </p>
              <p className="plan-terms">
                Then $15 a month. Cancel anytime.
              </p>
              <ul>
                <li>120 cloud generations a month</li>
                <li>Uploads to 100MB, input images to 4000×4000 px</li>
                <li>Up to 8x with face enhancement</li>
                <li>Priority queue</li>
              </ul>
              <a
                className="cta"
                href="/api/pay/checkout?plan=pro"
                data-shipsite-checkout
                data-product="pro"
              >
                Start Pro — $7 first month
              </a>
              <p className="plan-note">First month $7, then $15 a month. Cancel anytime.</p>
            </article>

            {/* Pro yearly */}
            <article className="plan">
              <h2 className="plan-name">Pro yearly</h2>
              <p className="plan-price">
                $13.25 <small>a month</small>
              </p>
              <p className="plan-terms">Save 12% — billed $159 yearly.</p>
              <ul>
                <li>The same 120 cloud generations a month</li>
                <li>The same limits as Pro monthly</li>
                <li>A lower rate over the year</li>
              </ul>
              <a
                className="cta quiet"
                href="/api/pay/checkout?plan=pro-yearly"
                data-shipsite-checkout
                data-product="pro-yearly"
              >
                Start Pro yearly — $159 a year
              </a>
            </article>
          </div>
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
      </main>
      <SiteFooter config={config} />
    </>
  );
}
