import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import BabyGodImagePage from "./BabyGodImagePage";
import AiBlogPostImagePage from "./AiBlogPostImagePage";
import ThreeDFigurineGeminiPage from "./3dFigurineGeminiPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import FreeImageUpscalerPage from "./FreeImageUpscalerPage";
import HowItWorksPage from "./HowItWorksPage";
import IncreaseImageResolutionPage from "./IncreaseImageResolutionPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPolicyPage from "./RefundPolicyPage";
import RefundPage from "./RefundPage";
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
  "/ai-baby-god-image-generator/": BabyGodImagePage,
  "/ai-blog-post-image-generator/": AiBlogPostImagePage,
  "/3d-figurine-gemini-ai-image-generator-free/": ThreeDFigurineGeminiPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/free-image-upscaler/": FreeImageUpscalerPage,
  "/how-it-works/": HowItWorksPage,
  "/increase-image-resolution/": IncreaseImageResolutionPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund-policy/": RefundPolicyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
};

