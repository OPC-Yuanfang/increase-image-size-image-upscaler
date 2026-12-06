"use client";

// The site's shared chrome: the header and the footer every page renders.
// Design: a quiet bar on the page ground — brand mark left, nav grouped next
// to it, one short row on a phone. No stretched links, no divider lines: the
// footer groups sit on a tone step. Free-first launch: no sign-in control.

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";

export type NavLink = { label: string; href: string };
export type FooterGroup = { title: string; links: NavLink[] };

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const pathname = currentPath ?? usePathname();
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="brand" aria-label={`${config.brandName} — home`}>
          {config.brandLogo ? (
            <img className="brand-logo" src={config.brandLogo} alt="" width={26} height={26} />
          ) : (
            <BrandMark />
          )}
          <span className="brand-name" data-wordmark={config.brandShort ?? config.brandName}>{config.brandShort ?? config.brandName}</span>
        </Link>
        <nav className="site-nav" aria-label="Main">
          {config.nav.map((link) => {
            const here = pathname === link.href || (link.href !== "/" && pathname.startsWith(link.href));
            return (
              <Link key={link.href} href={link.href} aria-current={here ? "page" : undefined}>
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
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
        {config.footerNote ? <p className="footer-note">{config.footerNote}</p> : null}
        <p className="footer-credit">
          <a href="https://shipsite.ai" rel="noopener">Made with ShipSite.ai</a>
        </p>
        <p className="footer-updated">
          Content last updated <time dateTime="2026-12-05">5 December 2026</time>
        </p>
      </div>
    </footer>
  );
}

// The brand mark: a framed photograph gaining size — an inner square with a
// stepped outline, in the site's ink and amber. Simple enough to read at 20px.
export function BrandMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" focusable="false">
      <rect x="1.5" y="1.5" width="23" height="23" rx="6" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M8 17.5 12 11l3 4.2 1.6-2.2L20.5 17.5Z" fill="var(--accent)" stroke="var(--accent)" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="10.4" cy="8.4" r="1.8" fill="var(--accent)" />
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
