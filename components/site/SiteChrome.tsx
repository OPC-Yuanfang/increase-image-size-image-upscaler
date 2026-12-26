"use client";

// The site's shared chrome: the header and the footer every page renders.
// Design (owner brief): a sticky h-16 glass bar — cobalt gradient square logo
// left, four text anchors centre, theme toggle and the cobalt "Start Upscaling"
// button right. Footer: deep charcoal (bg-neutral-950), white text, a bold
// two-line brand statement and three link columns (tool anchors / Free & Open
// Access / legal pages). No social links, no template credit. Sign-in: the
// AccountArea on the right carries the Sign in with Google control.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { SiteConfig } from "@/lib/site-config";
import { AccountArea } from "@/components/AccountArea";

export type NavLink = { label: string; href: string };
export type FooterGroup = { title: string; links: NavLink[] };

// Four text anchors, the owner's count: three home-section anchors plus the
// pricing page. Set here rather than read from config so the bar keeps the
// brief's four items on every page.
const NAV_ANCHORS: NavLink[] = [
  { label: "How It Works", href: "/#how-to-use" },
  { label: "Use Cases", href: "/#workbench" },
  { label: "Why Choose", href: "/#why-here" },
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

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const html = document.documentElement;
    // The stored choice wins; otherwise the CSS prefers-color-scheme block in
    // globals.css has already picked the OS preference, so just mirror it.
    let stored: string | null = null;
    try {
      stored = localStorage.getItem("theme");
    } catch { /* private mode */ }
    if (stored === "dark" || stored === "light") {
      html.classList.toggle("dark", stored === "dark");
      html.classList.toggle("light", stored !== "dark");
    }
    setDark(stored ? stored === "dark" : html.classList.contains("dark"));
  }, []);
  function toggle() {
    const next = !dark;
    setDark(next);
    const html = document.documentElement;
    html.classList.toggle("dark", next);
    html.classList.toggle("light", !next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch { /* private mode: the toggle still works for this visit */ }
  }
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={dark}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
        )}
      </svg>
    </button>
  );
}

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
          <ThemeToggle />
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

// The brand mark (owner brief): an optical viewfinder square with a cobalt
// gradient fill and a pixel arrow enlarging toward the top-right corner.
export function BrandMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" focusable="false" className="brand-mark">
      <defs>
        <linearGradient id="brand-cobalt" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2b6bf3" />
          <stop offset="100%" stopColor="#1230b8" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="24" height="24" rx="6" fill="url(#brand-cobalt)" />
      <rect x="6" y="6" width="9" height="9" rx="1.5" fill="none" stroke="#fff" strokeWidth="1.6" />
      <path d="M14 12h6v6h-3v-3h-3Z" fill="#fff" />
      <path d="M12 14l6-6m0 0h-4.2M18 8v4.2" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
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
