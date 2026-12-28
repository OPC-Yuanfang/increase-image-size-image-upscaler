"use client";

// The site's shared chrome: the header and the footer every page renders.
// Design (new plan, Darkroom Lightbox): a sticky h-16 glass bar on the warm
// dark ground — flat amber-and-ivory logo left, four text anchors centre,
// AccountArea and the amber "Start Upscaling" button right. No theme toggle:
// the darkroom ground is the site's single theme. Footer: the deeper walnut
// band, a bold two-line brand statement and three link columns. No social
// links, no template credit.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { SiteConfig } from "@/lib/site-config";
import { AccountArea } from "@/components/AccountArea";

export type NavLink = { label: string; href: string };
export type FooterGroup = { title: string; links: NavLink[] };

// Four text anchors: the new home's sections plus the two guide pages and
// pricing. config.nav overrides when the owner sets it in the Studio.
const NAV_ANCHORS: NavLink[] = [
  { label: "How It Works", href: "/#how" },
  { label: "Free Upscaler", href: "/free-image-upscaler/" },
  { label: "Resolution Guide", href: "/increase-image-resolution/" },
  { label: "Pricing", href: "/pricing/" },
];

const FOOTER_COLUMNS: FooterGroup[] = [
  {
    title: "Tool",
    links: [
      { label: "Upscale an image", href: "/#workbench" },
      { label: "How it works", href: "/#how-to-use" },
      { label: "Use cases", href: "/#workbench" },
      { label: "FAQ", href: "/#faq" },
    ],
  },
  {
    title: "Free & Open Access",
    links: [
      { label: "Free image upscaler", href: "/free-image-upscaler/" },
      { label: "Increase image resolution", href: "/increase-image-resolution/" },
      { label: "Baby god images", href: "/ai-baby-god-image-generator/" },
      { label: "Pricing", href: "/pricing/" },
      { label: "Contact", href: "/contact/" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Policy", href: "/privacy/" },
      { label: "Cookie Policy", href: "/cookies/" },
      { label: "Terms of Service", href: "/terms/" },
      { label: "Refund Policy", href: "/refund-policy/" },
    ],
  },
];

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const pathname = currentPath ?? usePathname();
  const onHome = pathname === "/";
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="brand" aria-label={`${config.brandName} — home`}>
          {config.brandLogo ? (
            <img src={config.brandLogo} className="brand-logo" alt="" width={26} height={26} />
          ) : (
            <BrandMark />
          )}
          <span className="brand-name">{config.brandName}</span>
        </Link>
        <nav className="site-nav" aria-label="Main">
          {(config.nav?.length ? config.nav : NAV_ANCHORS).map((link) => {
            const here =
              pathname === link.href ||
              (link.href !== "/" && !link.href.includes("/#") && pathname.startsWith(link.href));
            return (
              <Link key={link.href} href={link.href} aria-current={here ? "page" : undefined}>
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="site-header-actions">
          <AccountArea />
          {onHome ? (
            <a className="run-link header-cta" href="#workbench">Start Upscaling <span aria-hidden="true">→</span></a>
          ) : (
            <Link className="run-link header-cta" href="/#workbench">Start Upscaling <span aria-hidden="true">→</span></Link>
          )}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const groups = config.footerGroups?.length ? config.footerGroups : FOOTER_COLUMNS;
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <p className="footer-statement">
          Enlarge any image up to 8x, free, right in your browser.
          <br />
          No sign-up, no watermark, no upload — your photos never leave your device.
        </p>
        <div className="footer-groups">
          {groups.map((group) => (
            <div key={group.title} className="footer-group">
              <h2>{group.title}</h2>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="footer-credit">
          © {new Date().getFullYear()} {config.brandName}. Free to use, no account needed.
          {config.contactEmail ? (
            <>
              {" "}
              Reach us at <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>.
            </>
          ) : null}
        </p>
      </div>
    </footer>
  );
}

// The brand mark (design's mark, app/icon.svg): an optical viewfinder
// outline in the light ivory, a flat amber pixel square inside, and a pixel
// arrow enlarging toward the top-right corner. One flat colour — no gradient.
export function BrandMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" focusable="false" className="brand-mark">
      <rect x="1" y="1" width="24" height="24" rx="6" fill="none" stroke="#f4ede3" strokeWidth="1.6" />
      <rect x="6" y="6" width="9" height="9" rx="1.5" fill="#eaa23f" />
      <path d="M14 12h6v6h-3v-3h-3Z" fill="#f4ede3" />
      <path d="M12 14l6-6m0 0h-4.2M18 8v4.2" stroke="#f4ede3" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export default function SiteChrome({ config }: { config: SiteConfig }) {
  return (
    <>
      <SiteHeader config={config} />
      <SiteFooter config={config} />
    </>
  );
}
