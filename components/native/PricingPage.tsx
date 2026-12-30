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
import WeekResults from "./WeekResults";

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  void route;
  const plans = content.sections.find((s) => s.id === "plans");
  const comparison = content.sections.find((s) => s.id === "comparison");
  const trust = content.sections.find((s) => s.id === "trust");
  const ctaSection = content.sections.find((s) => s.id === "cta");

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <SiteHeader config={config} />
      <main id="main" className="page">
        <section className="section" id={plans?.id} aria-labelledby={`h-${plans?.id ?? "plans"}`}>
          <div className="section-body split">
            <div className="section-main">
              <h1>{content.h1}</h1>
              <Prose text={content.heroText ?? ""} className="lede" />
              <CheckoutNotice />
            </div>
            <aside className="section-aside">
              <h3>At a glance</h3>
              <ul className="point-list">
                <li>Free: 2x and 4x in your browser, no sign-up, one image per run, downloads included</li>
                <li>Pro: 8x, batch 10 and ZIP, files up to 25 MB — $9 a month (yearly billing below)</li>
                <li>Studio: batch 40, files up to 100 MB, top priority — $19.90 a month or $199 a year</li>
              </ul>
            </aside>
          </div>

          <PlanCards language={config.language ?? "en"} />
          <WeekResults />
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
            <div className="section-body split">
              <div className="section-main">
                <p className="lede">{trust.body}</p>
              </div>
              <aside className="section-aside">
                <h3>Already subscribed?</h3>
                <ul className="point-list">
                  <li>
                    <a href="/api/pay/portal" data-shipsite-billing-portal>
                      Manage or cancel your subscription
                    </a>{" "}
                    in the billing portal — sign in with the email you paid with.
                  </li>
                </ul>
              </aside>
            </div>
              <figure className="pay-flow">
              <svg
                viewBox="0 0 720 130"
                role="img"
                aria-label="Card details travel from your browser straight to Waffo's hosted checkout; this site's servers only receive the payment result."
              >
                <g fill="none" strokeWidth="2">
                  <rect x="14" y="42" width="184" height="46" rx="10" style={{ stroke: "var(--line)", fill: "var(--surface)" }} />
                  <rect x="266" y="42" width="188" height="46" rx="10" style={{ stroke: "var(--accent)", fill: "var(--surface)" }} />
                  <rect x="522" y="42" width="184" height="46" rx="10" style={{ stroke: "var(--line)", strokeDasharray: "5 5", fill: "var(--surface)" }} />
                  <path d="M202 65h56m0 0-10-7m10 7-10 7" style={{ stroke: "var(--accent)" }} strokeWidth="2.5" />
                  <path d="M458 65h56m0 0-10-7m10 7-10 7" style={{ stroke: "var(--muted)" }} />
                </g>
                <text x="106" y="70" textAnchor="middle" style={{ fill: "var(--text)" }} fontSize="15" fontWeight="600">Your browser</text>
                <text x="360" y="70" textAnchor="middle" style={{ fill: "var(--accent)" }} fontSize="15" fontWeight="600">Waffo checkout</text>
                <text x="614" y="70" textAnchor="middle" style={{ fill: "var(--muted)" }} fontSize="15">This site</text>
                <text x="230" y="30" textAnchor="middle" style={{ fill: "var(--accent)" }} fontFamily="var(--mono)" fontSize="12">card details</text>
                <text x="486" y="30" textAnchor="middle" style={{ fill: "var(--muted)" }} fontFamily="var(--mono)" fontSize="12">result only</text>
              </svg>
              <figcaption>Card details go from your browser straight to Waffo's hosted checkout — this site's servers only receive the payment result.</figcaption>
            </figure>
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
          <section className="section" id="faq" aria-labelledby="h-faq">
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
        {ctaSection ? (
          <section className="section" id={ctaSection.id} aria-labelledby={`h-${ctaSection.id}`}>
            <h2 id={`h-${ctaSection.id}`}>{ctaSection.title}</h2>
            <Prose text={ctaSection.body ?? ""} className="lede" />
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
