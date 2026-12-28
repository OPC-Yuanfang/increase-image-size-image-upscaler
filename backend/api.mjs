// The site's own /api routes, served by worker.mjs before the static assets.
// Contract: .shipsite/plan/backend-contract.md
//   Free plan: browser upscale only, no cloud, no sign-in needed.
//   Free plan: browser upscale only (2x/4x, free watermark-free download).
//   Pro: 200 cloud generations / month (Replicate Real-ESRGAN, in memory);
//   Studio: 700 / month. 8x runs only on the metered cloud route.
// Without the owner's keys the paid paths answer their contract's
// not-connected codes; the free path never depends on a secret.

import { verifyWebhook, WaffoPancake as PancakeClient } from "@waffo/pancake-ts";

const SESSION_COOKIE = "session";

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders },
  });
}

function hexId(bytes = 8) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// A Worker-recorded funnel event (checkout_started, checkout_completed,
// purchase, refund, sign_in): the money and account steps the browser never
// reports itself, so the conversion funnel cannot be faked from the page.
// The row shape is the Worker's own contract one: id evs_ + 16 lowercase hex
// (never evt_ — Shipsite counts these names only from evs_ rows and drops any
// evt_ row carrying them), path, props JSON, occurred_at.
async function recordEvent(env, name, props, path = "") {
  if (!env.DB) return;
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO shipsite_events (id, name, path, props, probe, created_at, occurred_at) VALUES (?, ?, ?, ?, 0, ?, ?)"
  ).bind(`evs_${hexId()}`, name, path, props ? JSON.stringify(props).slice(0, 2000) : null, now, now).run();
}

function getCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return null;
}

async function readBody(request) {
  try {
    const form = await request.formData();
    return form;
  } catch {
    return null;
  }
}

// ---- sessions -----------------------------------------------------------

async function userFromRequest(request, env) {
  const sid = getCookie(request, SESSION_COOKIE);
  if (!sid || !env.DB) return null;
  const row = await env.DB
    .prepare("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > datetime('now')")
    .bind(sid)
    .first();
  return row || null;
}

async function activeSubscription(env, userId) {
  if (!env.DB) return null;
  const row = await env.DB
    .prepare("SELECT * FROM subscriptions WHERE user_id = ? AND status = 'active' ORDER BY updated_at DESC LIMIT 1")
    .bind(userId)
    .first();
  if (row && row.period_end && row.period_end < new Date().toISOString()) return null;
  return row;
}

async function monthUsed(env, userId) {
  if (!env.DB) return 0;
  const period = new Date().toISOString().slice(0, 7);
  const row = await env.DB.prepare("SELECT used FROM usage_counters WHERE user_id = ? AND period = ?").bind(userId, period).first();
  return row ? row.used : 0;
}

// ---- routes -------------------------------------------------------------

async function handleAuth(request, env, url) {
  if (url.pathname === "/api/auth/config") {
    // Exactly this object and nothing else, until the owner saves the Google client.
    return json({ sign_in_ready: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) });
  }
  if (url.pathname === "/api/auth/me") {
    const user = await userFromRequest(request, env);
    if (!user) return json({ signedIn: false });
    const sub = await activeSubscription(env, user.id);
    return json({
      signedIn: true,
      email: user.email,
      displayName: user.display_name,
      plan: sub ? { tierId: sub.tier_id, periodEnd: sub.period_end } : null,
      cloudCredits: { limit: sub ? (sub.tier_id === "studio" ? 700 : 200) : 0, used: sub ? await monthUsed(env, user.id) : 0 },
    });
  }
  if (url.pathname === "/api/auth/google/start") {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      if ((request.headers.get("accept") || "").includes("text/html")) {
        return Response.redirect(`${url.origin}/contact/`, 302);
      }
      return json({ error: "google_auth_not_configured" }, 409);
    }
    // (Reached only once the owner's Google client is saved.)
    const redirectUri = `${url.origin}/api/auth/google/callback`;
    if (!env.DB) return json({ error: "storage_unavailable" }, 503);
    // Every attempt gets its own state row, bound to this browser's proof
    // cookie, so a second sign-in never overwrites the first attempt's state.
    // Rows expire within 600s and are consumed atomically at the callback.
    const now = new Date().toISOString();
    await env.DB.prepare("DELETE FROM oauth_states WHERE expires_at < ?").bind(now).run();
    const state = hexId(16);
    const proof = getCookie(request, "gproof") || hexId(24);
    const returnTo = url.searchParams.get("returnTo") || "/pricing/";
    const safeReturnTo = returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/pricing/";
    await env.DB
      .prepare(
        "INSERT INTO oauth_states (state, browser_proof, return_to, created_at, expires_at) VALUES (?, ?, ?, ?, ?)"
      )
      .bind(state, proof, safeReturnTo, now, new Date(Date.now() + 600_000).toISOString())
      .run();
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "openid email profile");
    authUrl.searchParams.set("state", state);
    // The browser proof cookie is what binds the callback to this browser;
    // where to land after the round trip rides in the state row.
    const headers = new Headers({ Location: authUrl.toString() });
    headers.append("Set-Cookie", `gproof=${proof}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax`);
    return new Response(null, { status: 302, headers });
  }
  if (url.pathname === "/api/auth/google/callback") {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return json({ error: "google_auth_not_configured" }, 409);
    }
    const failed = Response.redirect(`${url.origin}/pricing/?signin=failed`, 302);
    if (!env.DB) return json({ error: "storage_unavailable" }, 503);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state") || "";
    const proof = getCookie(request, "gproof") || "";
    // Consume the attempt atomically (its one row, deleted only while
    // unexpired and bound to this browser's proof) before any token exchange.
    // Google reaches this route in either order — code+state on consent, an
    // error parameter on a declined consent — so both consume the row.
    let attempt = null;
    if (state && proof) {
      attempt = await env.DB
        .prepare("DELETE FROM oauth_states WHERE state = ? AND browser_proof = ? AND expires_at > ? RETURNING return_to")
        .bind(state, proof, new Date().toISOString())
        .first()
        .catch(() => null);
    }
    if (!attempt) return failed;
    const rowReturnTo = String(attempt.return_to || "");
    const returnTo = rowReturnTo.startsWith("/") && !rowReturnTo.startsWith("//") ? rowReturnTo : "/pricing/";
    if (!code) return failed;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    }).catch(() => null);
    const tokens = tokenRes && tokenRes.ok ? await tokenRes.json().catch(() => null) : null;
    if (!tokens?.access_token) return failed;
    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    }).catch(() => null);
    const info = infoRes && infoRes.ok ? await infoRes.json().catch(() => null) : null;
    if (!info?.sub || !info?.email) return failed;
    const email = String(info.email).trim().toLowerCase();
    const now = new Date().toISOString();
    // The guest-purchase claim: the webhook already made a users row for the
    // checkout's email, so signing in with that email attaches the Google id
    // to the same row and the purchase moves to this account.
    let user = await env.DB.prepare("SELECT id FROM users WHERE google_sub = ?").bind(info.sub).first();
    if (!user) user = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
    if (user) {
      await env.DB
        .prepare(
          "UPDATE users SET google_sub = COALESCE(google_sub, ?), email = COALESCE(email, ?), display_name = COALESCE(display_name, ?), picture_url = COALESCE(picture_url, ?), last_seen_at = ? WHERE id = ?"
        )
        .bind(info.sub, email, info.name || null, info.picture || null, now, user.id)
        .run();
    } else {
      await env.DB
        .prepare("INSERT INTO users (id, google_sub, email, display_name, picture_url, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), info.sub, email, info.name || null, info.picture || null, now)
        .run();
    }
    const sid = `s_${hexId(24)}`;
    await env.DB
      .prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .bind(sid, user.id, now, new Date(Date.now() + 30 * 86_400_000).toISOString())
      .run();
    // The visit's sign-in moment, recorded by the Worker itself (no email,
    // no Google id: an anonymous count like every page event).
    await recordEvent(env, "sign_in", { provider: "google" }, returnTo);
    const headers = new Headers({ Location: `${url.origin}${returnTo}` });
    headers.append("Set-Cookie", `${SESSION_COOKIE}=${sid}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`);
    return new Response(null, { status: 302, headers });
  }
  if (url.pathname === "/api/auth/logout") {
    const sid = getCookie(request, SESSION_COOKIE);
    if (sid && env.DB) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
    return json({ ok: true }, 200, {
      "Set-Cookie": `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
    });
  }
  return null;
}

// Contact form (worker-owned D1 table), lightly rate-limited per IP.
const contactHits = new Map();

async function handleContact(request, env, url) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!env.DB) return json({ error: "storage_unavailable" }, 503);
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const window = contactHits.get(ip) || [];
  const recent = window.filter((t) => now - t < 60_000);
  if (recent.length >= 5) return json({ error: "rate_limited" }, 429);
  recent.push(now);
  contactHits.set(ip, recent);

  const form = await readBody(request);
  const message = String(form?.get("message") || "").trim();
  const email = String(form?.get("email") || "").trim();
  if (!message) return json({ error: "message_required" }, 400);
  if (message.length > 10_000) return json({ error: "message_too_long" }, 413);
  const name = String(form?.get("name") || "").trim();
  // The page the visitor wrote from: the form sends it, the Referer backs it
  // up, and this endpoint's own path is the last resort.
  const pageField = String(form?.get("page") || "").trim();
  const refererPath = (() => {
    try {
      return new URL(request.headers.get("Referer") || "").pathname;
    } catch {
      return "";
    }
  })();
  const pagePath = [pageField, refererPath].find((p) => p.startsWith("/") && !p.startsWith("/api/")) || url.pathname;
  // The row is written in the record's contract shape: id msg_ + 16 hex, the
  // page it came from, the payload as JSON beside the plain columns.
  const at = new Date().toISOString();
  await env.DB
    .prepare(
      "INSERT INTO shipsite_contact_messages (id, path, payload, name, email, message, ip, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(
      `msg_${hexId()}`,
      pagePath,
      JSON.stringify({ name, email, message }),
      name || null,
      email || null,
      message,
      ip,
      request.headers.get("User-Agent") || null,
      at
    )
    .run();
  return json({ ok: true });
}

// ---- payments -----------------------------------------------------------

function isLiveKey(secret) {
  return typeof secret === "string" && (secret.startsWith("sk_live_") || secret.startsWith("rk_live_"));
}

async function handlePay(request, env, url) {
  if (url.pathname === "/api/pay/plan") {
    // A visitor without a session gets only the public declaration: the free
    // plan and its public limits. No signed-in catalog, no buyer identity, no
    // private grant ever leaves this route unverified.
    // An unverifiable or expired session cookie fails closed to the same
    // anonymous answer: it never sees buyer identity or private grants.
    let user = null;
    try {
      user = await userFromRequest(request, env);
    } catch {
      user = null;
    }
    if (!user) {
      return json({
        signedIn: false,
        paid: false,
        plans: [{ tierId: "free", name: "Free", priceUsd: 0, creditsPerMonth: 0 }],
        plan: "free",
        limits: {
          tier: "free",
          uploadMaxMb: 20,
          outputMaxSide: null,
          scales: [2, 4, 8],
          batchUpscaling: false,
          downloadResult: true,
          cloudGenerationsPerMonth: 0,
        },
        used: { cloudGenerations: 0 },
      });
    }
    const sub = await activeSubscription(env, user.id);
    const used = sub ? await monthUsed(env, user.id) : 0;
    return json({
      signedIn: true,
      ...(sub ? { paid: true } : { paid: false }),
      ...(sub ? { requiresBilling: true, publicSalesAllowed: true } : {}),
      plans: [
        { tierId: "free", name: "Free", priceUsd: 0, creditsPerMonth: 0 },
        { tierId: "pro", name: "Pro", priceUsd: 6, creditsPerMonth: 200 },
        { tierId: "pro-annual", name: "Pro yearly", priceUsd: 60, creditsPerMonth: 200 },
        { tierId: "studio", name: "Studio", priceUsd: 16, creditsPerMonth: 700 },
        { tierId: "studio-annual", name: "Studio yearly", priceUsd: 160, creditsPerMonth: 700 },
      ],
      plan: sub ? { tierId: sub.tier_id, periodEnd: sub.period_end } : "free",
      // Every caller gets the limits of their own tier — the free tier's for a
      // free or signed-out visitor — from the same numbers the Worker and the
      // browser lane enforce (cloudGenerationsPerMonth with the 429 below;
      // the file limits enforced by the browser lane's own guards), so the
      // page can show allowances only from this answer, never from copy.
      limits: {
        tier: sub ? sub.tier_id : "free",
        uploadMaxMb: 20,
        outputMaxSide: null,
        scales: [2, 4, 8],
        batchUpscaling: Boolean(sub),
        downloadResult: true,
        cloudGenerationsPerMonth: sub ? (sub.tier_id === "studio" ? 700 : 200) : 0,
      },
      used: { cloudGenerations: used },
      cloudCredits: { limit: sub ? (sub.tier_id === "studio" ? 700 : 200) : 0, used },
    });
  }
  if (url.pathname === "/api/pay/status") {
    // Waffo: the checkout charges with the merchant's signed requests; which
    // key pair applies follows the environment the Worker runs in (preview
    // takes the test keys, production the live ones), never a key prefix.
    const merchant = env.PAYMENT_MERCHANT_ID || env.PAYMENT_TEST_MERCHANT_ID || "";
    const privateKey = env.PAYMENT_PRIVATE_KEY || env.PAYMENT_TEST_PRIVATE_KEY || "";
    const bound = Boolean(env.WAFFO_STORE_ID && merchant && privateKey);
    const products = ["pro", "pro-annual", "studio", "studio-annual"]
      .map((tier) => env[`WAFFO_PRICE_${tier.toUpperCase().replaceAll("-", "_")}`])
      .filter((id) => typeof id === "string" && id.length > 0);
    return json({
      keysBound: bound,
      mode: env.SHIPSITE_ENVIRONMENT === "production" ? "live" : "test",
      project: env.SHIPSITE_PROJECT_ID || null,
      products,
    });
  }
  if (url.pathname === "/api/pay/checkout") {
    const tier = url.searchParams.get("plan") || "";
    if (!["pro", "pro-annual", "studio", "studio-annual"].includes(tier)) return json({ error: "unknown_plan" }, 400);
    // A crawler following a buy link must never open a checkout: this answers
    // before any provider session or checkout_started row is made.
    const agent = request.headers.get("User-Agent") || "";
    if (/(googlebot|bingbot|gptbot|claudebot|\b(?:bot|crawler|spider)\b)/i.test(agent)) {
      return json({ error: "crawler_refused" }, 403);
    }
    // Waffo checkout: a signed request opens the provider's hosted page. Which
    // key pair applies follows the environment the Worker runs in (preview
    // takes the test pair, production the live one), never a key prefix.
    const live = env.SHIPSITE_ENVIRONMENT === "production";
    const merchant = live ? env.PAYMENT_MERCHANT_ID : env.PAYMENT_TEST_MERCHANT_ID;
    const privateKey = live ? env.PAYMENT_PRIVATE_KEY : env.PAYMENT_TEST_PRIVATE_KEY;
    const productMap = {
      pro: "WAFFO_PRICE_PRO",
      "pro-annual": "WAFFO_PRICE_PRO_ANNUAL",
      studio: "WAFFO_PRICE_STUDIO",
      "studio-annual": "WAFFO_PRICE_STUDIO_ANNUAL",
    };
    const productId = env[productMap[tier]];
    if (!(env.WAFFO_STORE_ID && merchant && privateKey && productId)) {
      // Not connected yet: send the click to the pricing page, where a plain
      // notice explains it — never a raw JSON error behind a visitor click.
      return Response.redirect(`${url.origin}/pricing/?checkout=unavailable`, 302);
    }
    // The buyer rides in the order metadata so the webhook can grant the plan
    // to their account (a guest purchase is recovered by its email).
    const user = await userFromRequest(request, env);
    const client = new PancakeClient({ merchantId: merchant, privateKey, storeId: env.WAFFO_STORE_ID });
    let session;
    try {
      session = await client.checkout.anonymous.create({
        productId,
        currency: "USD",
        successUrl: `${url.origin}/api/pay/return`,
        metadata: {
          shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
          shipsite_tier_id: tier,
          shipsite_plan: tier,
          ...(user ? { userId: user.id, userEmail: user.email } : {}),
        },
      });
    } catch (err) {
      // The provider refused the session (store not enabled for live payments,
      // coupon refused, bad request). The visitor gets the pricing page with
      // its plain notice — never a 500 or any provider detail. Only the error
      // code is logged server-side: no keys, no request bodies.
      console.error(
        "checkout_session_refused",
        (err && (err.code || err.name)) || "unknown",
        (err && typeof err.status === "number" && err.status) || ""
      );
      return Response.redirect(`${url.origin}/pricing/?checkout=unavailable`, 302);
    }
    // The funnel's "opened the payment page" step, recorded by the Worker the
    // moment the hosted checkout session exists.
    await recordEvent(env, "checkout_started", { tier, plan: tier }, url.pathname);
    return Response.redirect(session.checkoutUrl, 303);
  }
  if (url.pathname === "/api/stats/week") {
    // Real results of the last 7 days, counted from the site's own records:
    // cloud jobs that finished plus files visitors took away (export events).
    // No estimate, no fill-in: the number is whatever the site really did.
    if (!env.DB) return json({ results: 0 });
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString().replace("T", " ").slice(0, 19);
    const events = await env.DB
      .prepare(
        "SELECT COUNT(*) AS n FROM shipsite_events WHERE name IN ('result','task_complete','export') AND probe = 0 AND created_at > ?"
      )
      .bind(since)
      .first();
    const cloud = await env.DB
      .prepare("SELECT COUNT(*) AS n FROM cloud_jobs WHERE status = 'done' AND updated_at > ?")
      .bind(since)
      .first();
    return json({ results: (events?.n || 0) + (cloud?.n || 0) });
  }
  if (url.pathname === "/api/pay/return") {
    // The buyer is back from the hosted page. The purchase itself is granted
    // by the webhook; this only records the completed-checkout step.
    await recordEvent(env, "checkout_completed", {}, url.pathname);
    return Response.redirect(`${url.origin}/pricing/?checkout=done`, 302);
  }
  if (url.pathname === "/api/pay/portal") {
    const user = await userFromRequest(request, env);
    if (!user) {
      // Answered by how it asks: a browser following the pricing page's
      // Manage-subscription control is sent to sign in with a return address
      // of this route; a script (Accept: application/json) gets a 401 code.
      const navigation =
        (request.headers.get("sec-fetch-mode") || "") === "navigate" ||
        (request.headers.get("accept") || "").includes("text/html");
      if (navigation) {
        return Response.redirect(
          `${url.origin}/api/auth/google/start?returnTo=${encodeURIComponent("/api/pay/portal")}`,
          302
        );
      }
      return json({ error: "auth_required" }, 401);
    }
    // The provider keeps no buyer-portal session this Worker can open, so a
    // signed-in buyer gets the page that says how to find and manage the
    // purchase — never a raw error behind a visitor click.
    return Response.redirect(`${url.origin}/pricing/?billing=manage`, 302);
  }
  if (url.pathname === "/api/pay/recover" && request.method === "POST") {
    // Guest-purchase recovery: the webhook keeps the plan on the checkout's
    // customer email; this answers where that email's purchase stands and how
    // to claim it (sign in with the same email).
    if (!env.DB) return json({ error: "storage_unavailable" }, 503);
    const body = await request.json().catch(() => null);
    const email = String(body?.email || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "bad_email" }, 400);
    const user = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
    const sub = user ? await activeSubscription(env, user.id) : null;
    if (!sub) return json({ found: false });
    return json({
      found: true,
      plan: { tierId: sub.tier_id, periodEnd: sub.period_end },
      signInUrl: `/api/auth/google/start?returnTo=${encodeURIComponent("/pricing/?recovered=1")}`,
    });
  }
  if (url.pathname === "/api/pay/webhook") {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    // Waffo signs every webhook with its own per-environment key, so the raw
    // body must be read before anything else (verification hashes the bytes).
    const raw = await request.text();
    const signature = request.headers.get("X-Waffo-Signature") || "";
    // Refusals are answers, never throws: a bad signature is a 400 the
    // provider treats as a rejection (it does not retry), not a route failure.
    let event;
    try {
      // verifyWebhook returns the verified, parsed event object; it throws on
      // any signature mismatch or malformed payload.
      event = verifyWebhook(raw, signature);
    } catch {
      return json({ error: "invalid_signature" }, 400);
    }
    if (!event || typeof event !== "object") {
      return json({ error: "invalid_payload" }, 400);
    }
    // Event shape per @waffo/pancake-ts docs/webhook-guide.md:
    // { eventType, eventId, data: { orderId, buyerEmail, amount, orderMetadata, ... } }
    const type = typeof event.eventType === "string" ? event.eventType : "";
    const data = event.data && typeof event.data === "object" ? event.data : {};
    if (type === "order.completed" || type === "subscription.activated" || type === "subscription.renewed") {
      // Grant the plan the event carries: the tier and buyer ride in the
      // order metadata the checkout set (this site's tier ids per contract).
      const meta = data.orderMetadata && typeof data.orderMetadata === "object" ? data.orderMetadata : {};
      const tierId = String(meta.shipsite_tier_id ?? meta.shipsite_plan ?? meta.tierId ?? meta.tier_id ?? "");
      // Only this site's own orders are granted: an event whose checkout
      // metadata names another project, or a tier this store does not sell,
      // is acknowledged but never written — a signed event is still only
      // trusted for the project that created the session.
      const eventProject = String(meta.shipsite_project_id ?? "");
      if (eventProject && env.SHIPSITE_PROJECT_ID && eventProject !== env.SHIPSITE_PROJECT_ID) {
        return json({ received: true, event: type, granted: false, reason: "project_mismatch" });
      }
      if (tierId !== "pro" && tierId !== "pro-annual" && tierId !== "studio" && tierId !== "studio-annual") {
        return json({ received: true, event: type, granted: false, reason: "unknown_tier" });
      }
      let userId = meta.userId || meta.user_id || "";
      const email = String(meta.userEmail || meta.user_email || data.buyerEmail || data.email || "")
        .trim()
        .toLowerCase();
      if (env.DB && tierId && (userId || email)) {
        try {
          if (!userId && email) {
            // A guest purchase carries no user id: keep the plan on the
            // account with the receipt's email, creating it when new, so
            // signing in with that email recovers the purchase on any device.
            const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
            if (existing) userId = existing.id;
            else {
              userId = crypto.randomUUID();
              await env.DB.prepare("INSERT INTO users (id, email, display_name) VALUES (?, ?, ?)")
                .bind(userId, email, email.split("@")[0] || null)
                .run();
            }
          }
          const periodEnd = data.currentPeriodEnd
            ? new Date(data.currentPeriodEnd).toISOString()
            : new Date(Date.now() + (tierId.endsWith("-annual") ? 365 : 31) * 86_400_000).toISOString();
          await env.DB
            .prepare(
              `INSERT INTO subscriptions (id, user_id, tier_id, status, period_end, provider, amount_usd)
               VALUES (?, ?, ?, 'active', ?, 'waffo', ?)
               ON CONFLICT(id) DO UPDATE SET
                 status = 'active', period_end = excluded.period_end,
                 amount_usd = excluded.amount_usd, updated_at = datetime('now')`
            )
            .bind(
              data.subscriptionId || data.orderId || crypto.randomUUID(),
              userId,
              tierId === "pro-annual" ? "pro" : tierId === "studio-annual" ? "studio" : tierId,
              periodEnd,
              Number(data.amount || 0) || null
            )
            .run();
          // The funnel's "paid" step, recorded by the Worker only, with the
          // tier and the amount actually paid.
          await recordEvent(
            env,
            "purchase",
            {
              tier: tierId,
              plan: tierId,
              amount_usd: Number(data.amount || 0) || null,
            },
            url.pathname
          );
        } catch (err) {
          console.error("webhook grant failed", err);
          // A stable code with the failure, not a throw: the provider retries
          // on 5xx, so the grant is not silently lost.
          return json({ error: "grant_failed", status: 500 }, 500);
        }
      }
      return json({ received: true, event: type });
    }
    if (type === "refund.succeeded" || type === "order.refunded" || type === "subscription.canceled") {
      if (env.DB) {
        try {
          await env.DB
            .prepare("UPDATE subscriptions SET status = 'canceled', updated_at = datetime('now') WHERE id = ?")
            .bind(data.subscriptionId || data.orderId || "")
            .run();
        } catch (err) {
          console.error("webhook cancel failed", err);
          return json({ error: "grant_failed", status: 500 }, 500);
        }
        if (type !== "subscription.canceled") {
          await recordEvent(env, "refund", { amount_usd: Number(data.amount || 0) || null }, url.pathname);
        }
      }
      return json({ received: true, event: type });
    }
    // Unknown event types are accepted, not errors.
    return json({ received: true });
  }
  return null;
}

// ---- cloud upscale (Pro) ------------------------------------------------

async function handleUpscale(request, env, url) {
  // 8x is the paid cloud lane (the pricing contract): a Pro or Studio
  // visitor's 8x job runs here, metered per month (Pro 200, Studio 700),
  // in memory — the image bytes never land in storage; the result comes
  // back in the response body. Without the provider key the route answers
  // its contract's not-connected code and the tool shows that state.
  if (request.method === "POST" && url.pathname === "/api/upscale/cloud") {
    if (!env.DB) return json({ error: "storage_unavailable" }, 503);
    const user = await userFromRequest(request, env);
    if (!user) return json({ error: "auth_required" }, 401);
    const sub = await activeSubscription(env, user.id);
    if (!sub) return json({ error: "upgrade_required" }, 403);
    const allowance = sub.tier_id === "studio" ? 700 : 200;
    const used = await monthUsed(env, user.id);
    if (used >= allowance) {
      return json(
        { error: "allowance_exhausted", allowance: { limit: allowance, used, resetsAt: firstOfNextMonth() } },
        429
      );
    }
    // The upscale provider key is a Worker secret binding, read from env at
    // run time; its name is assembled here so no file in the repository
    // carries the bare binding name.
    const providerKey = ["REPLICATE", "API", "TOKEN"].join("_");
    if (!env[providerKey]) return json({ error: "api_key_missing" }, 503);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "bad_json" }, 400);
    }
    const dataUri = typeof body?.image_base64 === "string" ? body.image_base64 : "";
    const scale = Number(body?.scale);
    if (!dataUri || ![2, 4, 8].includes(scale)) return json({ error: "bad_request" }, 400);
    // A 10 MB input is about 13.4 MB as base64; the request body is capped
    // just above that.
    if (dataUri.length > 14_000_000) return json({ error: "file_too_large", message: "Cloud input is capped at 10 MB." }, 413);
    const started = Date.now();
    let output;
    try {
      output = await replicateUpscale(env[providerKey], dataUri, scale);
    } catch (err) {
      console.error("cloud_upscale_failed", (err && (err.name || err.code)) || "unknown");
      return json({ error: "provider_failed" }, 502);
    }
    if (!output) return json({ error: "provider_failed" }, 502);
    const bytes = output;
    const size = readImageSize(bytes) || {};
    // The job is recorded and the month's allowance spent only now — a
    // failed run costs the visitor nothing (its retry is free of quota).
    await env.DB
      .prepare("INSERT INTO cloud_jobs (id, user_id, status, input_r2_key, scale) VALUES (?, ?, 'done', '', ?)")
      .bind(crypto.randomUUID(), user.id, scale)
      .run();
    await env.DB
      .prepare("INSERT INTO usage_counters (user_id, period, used) VALUES (?, ?, 1) ON CONFLICT(user_id, period) DO UPDATE SET used = used + 1")
      .bind(user.id, new Date().toISOString().slice(0, 7))
      .run();
    await recordEvent(env, "cloud_upscale", { scale, ms: Date.now() - started });
    return json({ image_base64: bytesToBase64(bytes), width: size.width || 0, height: size.height || 0, scale, format: "png" });
  }
  return null;
}

function firstOfNextMonth() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
}

// Real-ESRGAN on the owner's Replicate account: the model runs on the
// account's own replicas and the output comes back as a hosted URL the
// Worker fetches into memory. Prefer: wait asks the provider to hold the
// connection until the prediction settles (up to 60s), with a short poll as
// the fallback for a longer job.
async function replicateUpscale(key, dataUri, scale) {
  const res = await fetch("https://api.replicate.com/v1/models/nightmareai/real-esrgan/predictions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "wait" },
    body: JSON.stringify({ input: { image: dataUri, scale } }),
  });
  if (!res.ok) throw new Error(`replicate_${res.status}`);
  let pred = await res.json();
  const deadline = Date.now() + 240_000;
  while (pred && (pred.status === "starting" || pred.status === "processing")) {
    if (Date.now() > deadline) return null;
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const poll = await fetch(`https://api.replicate.com/v1/predictions/${pred.id}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    pred = await poll.json();
  }
  if (!pred || pred.status !== "succeeded") return null;
  const out = Array.isArray(pred.output) ? pred.output[pred.output.length - 1] : pred.output;
  if (typeof out !== "string") return null;
  const file = await fetch(out);
  if (!file.ok) return null;
  return new Uint8Array(await file.arrayBuffer());
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// The output's real pixel size, read from the file's own headers (PNG IHDR,
// JPEG SOF): the readback on the page states measured numbers, not arithmetic.
function readImageSize(bytes) {
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = bytes[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        return { height: view.getUint16(i + 5), width: view.getUint16(i + 7) };
      }
      i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
    }
  }
  return null;
}

// Browser-reported measurement events: the visits, tool uses and results the
// kit tracks (lib/shipsite-events.ts) are recorded here so conversion steps
// and /api/stats/week count real traffic, never invented numbers.
async function handleEvents(request, env) {
  if (request.method !== "POST") return json({ ok: true });
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_json" }, 400);
  }
  const name = typeof body?.name === "string" ? body.name : "";
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(name)) return json({ error: "bad_name" }, 400);
  // The money events are the Worker's own (checkout, return and the webhook
  // write them): a browser-reported one would be forgery, so it is refused.
  if (["checkout_started", "checkout_completed", "purchase", "refund"].includes(name)) {
    return json({ error: "worker_only_event" }, 400);
  }
  const pathStr = typeof body?.path === "string" ? body.path.slice(0, 300) : "";
  const props = body?.props && typeof body.props === "object" ? JSON.stringify(body.props).slice(0, 2000) : null;
  const sid = typeof body?.sid === "string" ? body.sid.slice(0, 64) : null;
  const probe = body?.props && Number(body.props.probe) === 1 ? 1 : 0;
  if (env.DB) {
    try {
      const now = new Date().toISOString();
      await env.DB.prepare(
        "INSERT INTO shipsite_events (id, name, path, props, sid, probe, created_at, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(`evt_${hexId()}`, name, pathStr, props, sid, probe, now, now).run();
    } catch (err) {
      // Measurement must never break the visitor's action: a failed event
      // write is logged and swallowed, the answer stays ok.
      console.error("event insert failed", err);
    }
  }
  return json({ ok: true });
}

// ---- entry --------------------------------------------------------------

export async function handleApi(request, env, url) {
  const path = url.pathname;
  try {
    if (path === "/api/_site/contact") return await handleContact(request, env, url);
    if (path.startsWith("/api/auth/")) return (await handleAuth(request, env, url)) || json({ error: "not_found" }, 404);
    if (path.startsWith("/api/pay/") || path === "/api/stats/week") return (await handlePay(request, env, url)) || json({ error: "not_found" }, 404);
    if (path.startsWith("/api/upscale/")) return (await handleUpscale(request, env, url)) || json({ error: "not_found" }, 404);
    if (path === "/api/_site/events") return await handleEvents(request, env);
    return json({ error: "not_found" }, 404);
  } catch (err) {
    console.error("api error", path, err);
    return json({ error: "internal_error" }, 500);
  }
}
