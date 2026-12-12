"use client";

// The pricing page's plan cards: Free and Pro side by side, with the
// monthly/annual billing toggle the page's own contract demands (P21). The
// annual terms appear by switching the toggle, never as a third card. Each
// price fact renders once, in the card where the visitor decides with it;
// the numbers that differ per tier live in the comparison table below.

import { useState } from "react";
import { uiStringsFor } from "@/lib/ui-strings";

export default function PlanCards({ language }: { language: string }) {
  const t = uiStringsFor(language);
  const [annual, setAnnual] = useState(false);
  return (
    <>
      <div className="billing-toggle" role="group" aria-label={t.billingLabel}>
        <button type="button" aria-pressed={!annual} onClick={() => setAnnual(false)}>
          {t.billingMonthly}
        </button>
        <button type="button" aria-pressed={annual} onClick={() => setAnnual(true)}>
          {t.billingAnnual}
        </button>
      </div>

      <div className="plangrid">
        {/* Free */}
        <article className="plan">
          <h2 className="plan-name">{t.planFreeName}</h2>
          <p className="plan-price">
            $0 <small>{t.planFreeNote}</small>
          </p>
          <ul>
            <li>{t.freeList1}</li>
            <li>{t.freeList2}</li>
            <li>{t.freeList3}</li>
            <li>{t.freeList4}</li>
          </ul>
          <a className="cta quiet" href="/">{t.freeCta}</a>
        </article>

        {/* Pro — the entry offer leads; the toggle switches its price */}
        <article className="plan featured">
          <h2 className="plan-name">{t.planProName}</h2>
          <p className="plan-price">
            {annual ? t.proPriceAnnual : t.proPriceMonthly}{" "}
            <small>{annual ? t.planPriceNoteAnnual : t.planPriceNoteMonthly}</small>
          </p>
          <p className="plan-terms">{annual ? t.planProTermsAnnual : t.planProTermsMonthly}</p>
          <ul>
            <li>{t.proList1}</li>
            <li>{t.proList2}</li>
            <li>{t.proList3}</li>
            <li>{t.proList4}</li>
            <li>{t.proList5}</li>
          </ul>
          {/* Both billing periods keep their own checkout link in the page's
              HTML; the toggle only switches which pair shows, so the annual
              tier is buyable without a press. */}
          <a
            className="cta"
            data-shipsite-checkout="true"
            data-product="pro"
            href="/api/pay/checkout?plan=pro"
            rel="nofollow"
            hidden={annual}
          >
            {t.proCta}
          </a>
          <a
            className="cta"
            data-shipsite-checkout="true"
            data-product="pro-annual"
            href="/api/pay/checkout?plan=pro-annual"
            rel="nofollow"
            hidden={!annual}
          >
            {t.proCtaAnnual}
          </a>
          <p className="plan-terms">{t.planProGuarantee}</p>
        </article>
      </div>
    </>
  );
}
