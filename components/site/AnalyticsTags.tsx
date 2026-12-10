"use client";

// The owner's measurement, mounted once in the root layout (app/layout.tsx).
// Renders nothing: in a production-only effect it reads analyticsTags from
// lib/site-config.json (Shipsite keeps that object current from the owner's
// settings, so an id change never needs a code change) and appends each
// vendor's tag to document.head. Every script address named here is one of
// the four vendor endpoints or the Plausible src read from the config, and
// the production CSP allows exactly these hosts (scripts/csp-script-hosts.mjs).
// Never on a preview: the effect returns early unless the build was compiled
// with NEXT_PUBLIC_BUILD_ENV=production.

import { useEffect } from "react";
import { siteConfig, isPreviewDeployment } from "@/lib/site-config";

type AnalyticsTagsConfig = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  /** Cloudflare Web Analytics token (data-cf-beacon). */
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

type VendorWindow = Window & {
  dataLayer?: unknown[];
  // GA4's gtag: arguments are pushed onto dataLayer verbatim.
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};

function appendScript(src: string, attrs: Record<string, string> = {}): void {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attrs)) {
    script.setAttribute(name, value);
  }
  document.head.appendChild(script);
}

export default function AnalyticsTags() {
  useEffect(() => {
    if (isPreviewDeployment()) return;
    const tags = (siteConfig.analyticsTags ?? {}) as AnalyticsTagsConfig;
    const vendorWindow = window as VendorWindow;

    // GA4: the gtag.js bootstrap, then the loader script.
    if (tags.ga4) {
      vendorWindow.dataLayer = vendorWindow.dataLayer || [];
      vendorWindow.gtag = function gtag(...args: unknown[]) {
        (vendorWindow.dataLayer as unknown[]).push(args);
      };
      vendorWindow.gtag("js", new Date());
      vendorWindow.gtag("config", tags.ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${tags.ga4}`);
    }

    // Microsoft Clarity: the queue shim, then the tag script.
    if (tags.clarity) {
      const w = vendorWindow;
      if (!w.clarity) {
        w.clarity = function clarity(...args: unknown[]) {
          if (!w.clarity) return;
          w.clarity.q = w.clarity.q || [];
          w.clarity.q.push(args);
        };
      }
      appendScript(`https://www.clarity.ms/tag/${tags.clarity}`);
    }

    // Google Tag Manager: the dataLayer gtm.start event, then the container.
    if (tags.gtm) {
      vendorWindow.dataLayer = vendorWindow.dataLayer || [];
      vendorWindow.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${tags.gtm}`);
    }

    // Cloudflare Web Analytics: the beacon with its token attribute.
    if (tags.cloudflare) {
      appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible: src and domain come from the config, never written here.
    if (tags.plausible?.src) {
      const attrs: Record<string, string> = {};
      if (tags.plausible.domain) {
        attrs["data-domain"] = tags.plausible.domain;
      }
      appendScript(tags.plausible.src, attrs);
    }
  }, []);

  return null;
}
