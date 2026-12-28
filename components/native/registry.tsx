import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import FreeImageUpscalerPage from "./FreeImageUpscalerPage";
import IncreaseImageResolutionPage from "./IncreaseImageResolutionPage";
import BabyGodImagePage from "./BabyGodImagePage";
import AiBlogPostImagePage from "./AiBlogPostImagePage";
import HowItWorksPage from "./HowItWorksPage";
import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPolicyPage from "./RefundPolicyPage";
import TermsPage from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/free-image-upscaler/": FreeImageUpscalerPage,
  "/increase-image-resolution/": IncreaseImageResolutionPage,
  "/ai-baby-god-image-generator/": BabyGodImagePage,
  "/ai-blog-post-image-generator/": AiBlogPostImagePage,
  "/how-it-works/": HowItWorksPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund-policy/": RefundPolicyPage,
  "/terms/": TermsPage,
};

