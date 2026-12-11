// Sets up this site's Waffo catalog: one product per tier (pro $15/mo, pro-annual
// $159/yr) tagged shipsite_project_id / shipsite_tier_id, plus the $7-first-month
// intro coupon (USD 8.00 off, one billing period) for the Pro tier.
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
    amount: "15.00",
    description: "Unlimited enlargements, batch upscaling, full-size downloads",
  },
  {
    tier: "pro-annual",
    name: "Increase Image Size Pro — Annual",
    billingPeriod: "yearly",
    amount: "159.00",
    description: "Unlimited enlargements, batch upscaling, full-size downloads, billed yearly",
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
        (pr) => pr.currency === "USD" && String(pr.priceInfo?.amount) === t.amount,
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

// Intro offer: $7 first month on Pro = USD 8.00 off the first billing period.
// One billing period only (duration once); a promotion code with a per-customer
// limit of 1 is the new-customer restriction for identified buyers.
let couponId = env.WAFFO_INTRO_COUPON || "";
if (!couponId) {
  const code = "PRO-INTRO7";
  try {
    const { coupon } = await client.coupons.create(
      {
        storeId,
        name: "Pro first month $7",
        code,
        discount: { type: "fixed_amount", amountOff: { USD: "8.00" } },
        duration: "once",
        productIds: [results.pro],
        promotionCodes: [{ code: "PRO-NEW", restrictions: { perCustomerLimit: 1 } }],
      },
      { idempotencyKey: `${project}-pro-intro7` },
    );
    couponId = coupon.id;
    console.log(`created coupon ${code}: ${coupon.id}`);
  } catch (err) {
    console.log(`coupon create failed: ${err.message ?? err}`);
  }
} else {
  console.log(`reused coupon ${couponId}`);
}

console.log(
  JSON.stringify({
    ok: true,
    test,
    storeId,
    project,
    products: results,
    couponId,
    wrangler: {
      WAFFO_PRICE_PRO: results.pro,
      WAFFO_PRICE_PRO_ANNUAL: results["pro-annual"],
      WAFFO_INTRO_COUPON: couponId,
    },
  }),
);
