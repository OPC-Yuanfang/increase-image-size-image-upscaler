"use client";

// The pricing page's plan cards: Free and Pro side by side, with the
// monthly/annual billing toggle the page's own contract demands (P21). The
// annual terms appear by switching the toggle, never as a third card. Each
// price fact renders once, in the card where the visitor decides with it;
// the numbers that differ per tier live in the comparison table below.

import { useState } from "react";
import { uiStringsFor, formatMessage, type UiStrings } from "@/lib/ui-strings";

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

        {/* Studio — the heavy-workload tier; it anchors the grid, the entry
            offer stays Pro's card. */}
        <article className="plan">
          <h2 className="plan-name">{t.planStudioName}</h2>
          <p className="plan-price">
            {annual ? t.studioPriceAnnual : t.studioPriceMonthly}{" "}
            <small>{annual ? t.planPriceNoteAnnual : t.planPriceNoteMonthly}</small>
          </p>
          <p className="plan-terms">{annual ? t.planStudioTermsAnnual : t.planStudioTermsMonthly}</p>
          <ul>
            <li>{t.studioList1}</li>
            <li>{t.studioList2}</li>
            <li>{t.studioList3}</li>
            <li>{t.studioList4}</li>
            <li>{t.studioList5}</li>
          </ul>
          <a
            className="cta"
            data-shipsite-checkout="true"
            data-product="studio"
            href="/api/pay/checkout?plan=studio"
            rel="nofollow"
            hidden={annual}
          >
            {t.studioCta}
          </a>
          <a
            className="cta"
            data-shipsite-checkout="true"
            data-product="studio-annual"
            href="/api/pay/checkout?plan=studio-annual"
            rel="nofollow"
            hidden={!annual}
          >
            {t.studioCtaAnnual}
          </a>
          <p className="plan-terms">{t.planProGuarantee}</p>
        </article>
      </div>
      <RecoverEntry t={t} />
    </>
  );
}

/* Guest-purchase recovery: the plan a guest checkout buys belongs to the
   checkout's customer email until that email signs in and claims it. This
   is where the pricing page sends that visitor. */
function RecoverEntry({ t }: { t: UiStrings }) {
  const [email, setEmail] = useState("");
  const [stage, setStage] = useState<"idle" | "checking" | "found" | "missing" | "fail">("idle");
  const [plan, setPlan] = useState<{ tier: string; end: string; url: string } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (!address || stage === "checking") return;
    setStage("checking");
    try {
      const res = await fetch("/api/pay/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: address }),
      });
      const data: { found?: boolean; plan?: { tierId?: string; periodEnd?: string }; signInUrl?: string } =
        await res.json().catch(() => null);
      if (res.ok && data?.found && data.plan) {
        const end = data.plan.periodEnd ? new Date(data.plan.periodEnd) : null;
        setPlan({
          tier: (data.plan.tierId || "").startsWith("studio") ? "Studio" : "Pro",
          end: end && !Number.isNaN(end.getTime())
            ? end.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })
            : "",
          url: data.signInUrl || "/api/auth/google/start",
        });
        setStage("found");
      } else if (res.ok) {
        setStage("missing");
      } else {
        setStage("fail");
      }
    } catch {
      setStage("fail");
    }
  }

  return (
    <section className="plan-recover" aria-labelledby="recover-heading">
      <h2 id="recover-heading">{t.recoverTitle}</h2>
      <p>{t.recoverHint}</p>
      <form className="recover-form" onSubmit={submit}>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t.recoverPlaceholder}
          aria-label={t.recoverPlaceholder}
        />
        <button type="submit" className="wb-quiet" data-shipsite-restore-purchase="true">
          {stage === "checking" ? t.recoverChecking : t.recoverCta}
        </button>
      </form>
      {stage === "found" && plan ? (
        <p role="status">
          {formatMessage(t.recoverFound, { tier: plan.tier, date: plan.end })}{" "}
          <a href={plan.url}>{t.recoverSignIn}</a>
        </p>
      ) : null}
      {stage === "missing" ? <p role="status">{t.recoverNotFound}</p> : null}
      {stage === "fail" ? <p role="alert">{t.recoverFail}</p> : null}
    </section>
  );
}
