// Sets up this site's Waffo catalog: one product per contract tier (pro $9/mo,
// pro-annual $90/yr, studio $19.90/mo, studio-annual $199/yr) tagged
// shipsite_project_id / shipsite_tier_id, then archives (inactive) any other
// product of this project in the store — prices left by an earlier contract —
// and deactivates the old intro coupon. No intro offer in contract 1.3.
// Reuses what matches instead of recreating: products are matched on
// billingPeriod + USD amount within this project's store.
import { WaffoPancake } from "@waffo/pancake-ts";

const env = process.env;
const project = env.SHIPSITE_PROJECT_ID || "";
const storeId = env.WAFFO_STORE_ID || "";
const test = Boolean(env.SHIPSITE_SECRET_PAYMENT_TEST_PRIVATE_KEY);
const merchantId =
  env.SHIPSITE_SECRET_PAYMENT_TEST_MERCHANT_ID ||
  env.SHIPSITE_SECRET_PAYMENT_MERCHANT_ID ||
  "";
const privateKey =
  env.SHIPSITE_SECRET_PAYMENT_TEST_PRIVATE_KEY ||
  env.SHIPSITE_SECRET_PAYMENT_PRIVATE_KEY ||
  "";

if (!project || !storeId || !merchantId || !privateKey) {
  console.error(
    JSON.stringify({
      error: "missing_setup_inputs",
      project: Boolean(project),
      storeId: Boolean(storeId),
      merchantId: Boolean(merchantId),
      privateKey: Boolean(privateKey),
      test,
    }),
  );
  process.exit(1);
}

const client = new WaffoPancake({ merchantId, privateKey, storeId });

const TIERS = [
  {
    tier: "pro",
    name: "Increase Image Size Pro — Monthly",
    billingPeriod: "monthly",
    amount: "9.00",
    description: "Batch of 10 with ZIP download, up to 8x, files up to 25 MB, priority in the queue",
  },
  {
    tier: "pro-annual",
    name: "Increase Image Size Pro — Annual",
    billingPeriod: "yearly",
    amount: "90.00",
    description: "Everything in Pro monthly, billed once a year ($7.50 a month equivalent)",
  },
  {
    tier: "studio",
    name: "Increase Image Size Studio — Monthly",
    billingPeriod: "monthly",
    amount: "19.90",
    description: "Batch of 40, files up to 100 MB, up to 8x, top of the queue, email support",
  },
  {
    tier: "studio-annual",
    name: "Increase Image Size Studio — Annual",
    billingPeriod: "yearly",
    amount: "199.00",
    description: "Everything in Studio monthly, billed once a year ($16.58 a month equivalent)",
  },
];

const existing = await client.graphql.query({
  query: `query ($storeId: String!) {
    subscriptionProducts(storeId: $storeId) {
      id name billingPeriod status
      prices { currency priceInfo { amount } }
      metadata
    }
  }`,
  variables: { storeId },
});
const products = existing?.data?.subscriptionProducts ?? existing?.subscriptionProducts ?? [];
console.log(`found ${products.length} subscription products in store ${storeId}`);

const results = {};
for (const t of TIERS) {
  let match = products.find(
    (p) =>
      p.billingPeriod === t.billingPeriod &&
      (p.prices ?? []).some(
        (pr) => pr.currency === "USD" && Number(pr.priceInfo?.amount) === Number(t.amount),
      ),
  );
  if (!match) {
    const { product } = await client.subscriptionProducts.create({
      storeId,
      name: t.name,
      billingPeriod: t.billingPeriod,
      prices: { USD: { amount: t.amount, taxCategory: "saas" } },
      description: t.description,
      metadata: { shipsite_project_id: project, shipsite_tier_id: t.tier, shipsite_plan: t.tier },
    });
    await client.subscriptionProducts.publish({ id: product.id });
    try {
      await client.subscriptionProducts.updateStatus({ id: product.id, status: "active" });
    } catch (err) {
      console.log(`updateStatus(${product.id}) -> ${err.message ?? err}`);
    }
    match = { ...product, created: true };
    console.log(`created ${t.tier}: ${product.id}`);
  } else {
    console.log(`reused ${t.tier}: ${match.id} (${match.status})`);
  }
  results[t.tier] = match.id;
}

// Archive pass: a product of this project in the store that no contract tier
// matches (prices left by an earlier contract) is set inactive so nobody can
// still buy it. Prices are compared as numbers.
const contract = new Set(TIERS.map((t) => `${t.billingPeriod}:USD:${Number(t.amount)}`));
for (const p of products) {
  let meta = p.metadata ?? {};
  if (typeof meta === "string") {
    try { meta = JSON.parse(meta); } catch { meta = {}; }
  }
  const price = (p.prices ?? []).find((pr) => pr.currency === "USD");
  const key = price ? `${p.billingPeriod}:USD:${Number(price.priceInfo?.amount)}` : "";
  const ours =
    meta.shipsite_project_id === project || String(p.name || "").startsWith("Increase Image Size");
  if (!ours || (key && contract.has(key)) || p.status === "inactive") continue;
  try {
    await client.subscriptionProducts.updateStatus({ id: p.id, status: "inactive" });
    console.log(`archived ${p.name}: ${p.id}`);
  } catch (err) {
    console.log(`archive failed for ${p.id}: ${err.message ?? err}`);
  }
}

// The pricing contract has no intro offer: deactivate any intro coupon this
// project still carries (permanent; its promotion codes are released too).
const couponId = env.WAFFO_INTRO_COUPON || "";
if (couponId) {
  try {
    await client.coupons.deactivate({ id: couponId });
    console.log(`deactivated intro coupon ${couponId}`);
  } catch (err) {
    console.log(`coupon deactivate skipped: ${err.message ?? err}`);
  }
}

console.log(
  JSON.stringify({
    ok: true,
    test,
    storeId,
    project,
    products: results,
    wrangler: {
      WAFFO_PRICE_PRO: results.pro,
      WAFFO_PRICE_PRO_ANNUAL: results["pro-annual"],
      WAFFO_PRICE_STUDIO: results.studio,
      WAFFO_PRICE_STUDIO_ANNUAL: results["studio-annual"],
    },
  }),
);
