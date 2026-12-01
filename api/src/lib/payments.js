// Stripe payments for Accountapoint's own services, using Stripe's hosted Checkout page,
// so card details never reach this app. Talks to Stripe's REST API directly (no SDK).
//
// What can be bought:
//   - any product whose Stripe Price id is set in STRIPE_PRICES (JSON: {"formation":"price_...", ...}).
//     Monthly plans and per-payslip billing need a recurring Price created in the Stripe dashboard.
//   - otherwise, any one-off service whose price is "confirmed" in the main site's price feed.
// Anything else (prices still "to be confirmed") cannot be bought yet; the page shows Apply instead.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';
import { getServices } from './catalog.js';

const STRIPE = 'https://api.stripe.com/v1';

export const stripeReady = () => /^(sk|rk)_(test|live)_/.test(config.stripeKey);

function priceIds() {
  try {
    const map = JSON.parse(config.stripePrices || '{}');
    return map && typeof map === 'object' ? map : {};
  } catch {
    return {};
  }
}

// The products a visitor can pay for right now, with what Stripe needs for each.
export async function sellableProducts(fetchImpl = fetch) {
  const services = await getServices(fetchImpl);
  const ids = priceIds();
  const out = [];
  for (const s of services) {
    const priceId = typeof ids[s.product_key] === 'string' && ids[s.product_key].startsWith('price_') ? ids[s.product_key] : '';
    const recurring = s.billing === 'monthly' || s.billing === 'per_payslip';
    if (priceId) out.push({ key: s.product_key, label: s.label, priceId, mode: recurring ? 'subscription' : 'payment' });
    else if (!recurring && s.status === 'confirmed' && Number.isInteger(s.amount_pence) && s.amount_pence > 0) {
      out.push({ key: s.product_key, label: s.label, amountPence: s.amount_pence, mode: 'payment' });
    }
  }
  return out;
}

// Form-encodes nested objects the way Stripe expects: a[b][0][c]=x
export function stripeForm(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === '') continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') stripeForm(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}

export function checkoutParams(product, { ref, siteUrl }) {
  const lineItem = product.priceId
    ? { price: product.priceId, quantity: 1 }
    : { price_data: { currency: 'gbp', unit_amount: product.amountPence, product_data: { name: product.label } }, quantity: 1 };
  const params = {
    mode: product.mode,
    line_items: [lineItem],
    success_url: `${siteUrl}/?paid=${encodeURIComponent(product.key)}#ask`,
    cancel_url: `${siteUrl}/#tools`,
    client_reference_id: ref || undefined,
    metadata: { product: product.key, ref: ref || '' },
    billing_address_collection: 'required',
    phone_number_collection: { enabled: 'true' },
    tax_id_collection: { enabled: 'true' },
    allow_promotion_codes: 'true',
  };
  if (product.mode === 'payment') {
    params.customer_creation = 'always';
    params.invoice_creation = { enabled: 'true' }; // a proper receipt/invoice for the customer
  } else {
    params.subscription_data = { metadata: { product: product.key, ref: ref || '' } };
  }
  if (config.termsUrl) params.consent_collection = { terms_of_service: 'required' };
  return params;
}

export async function createCheckout(productKey, { ref, siteUrl, fetchImpl = fetch }) {
  const product = (await sellableProducts(fetchImpl)).find((p) => p.key === productKey);
  if (!product) return null;
  const res = await fetchImpl(`${STRIPE}/checkout/sessions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: stripeForm(checkoutParams(product, { ref, siteUrl })).toString(),
    signal: AbortSignal.timeout(10000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.url) throw new Error(`Stripe ${res.status}: ${body?.error?.message || 'no checkout url'}`);
  return body.url;
}

// Checks the Stripe-Signature header (HMAC-SHA256 of "timestamp.body" with the webhook secret).
export function verifyStripeSignature(rawBody, header, secret, toleranceSec = 300, now = Date.now()) {
  if (!header || !secret) return false;
  const parts = {};
  const sigs = [];
  for (const piece of header.split(',')) {
    const [k, v] = piece.split('=');
    if (k === 't') parts.t = v;
    if (k === 'v1') sigs.push(v);
  }
  const t = Number(parts.t);
  if (!t || Math.abs(now / 1000 - t) > toleranceSec || !sigs.length) return false;
  const expected = createHmac('sha256', secret).update(`${parts.t}.${rawBody}`).digest();
  return sigs.some((s) => {
    const got = Buffer.from(s, 'hex');
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

// Turns a Stripe event into a sale record (or null if it's not one we act on).
export function saleFromEvent(event) {
  const o = event?.data?.object || {};
  if (event?.type === 'checkout.session.completed' || event?.type === 'checkout.session.async_payment_succeeded') {
    if (o.payment_status !== 'paid' && o.payment_status !== 'no_payment_required') return null;
    const d = o.customer_details || {};
    return {
      kind: 'sale', id: o.id, ref: o.client_reference_id || o.metadata?.ref || '', createdAt: new Date().toISOString(),
      product: o.metadata?.product || '', amountPence: o.amount_total ?? 0, currency: o.currency || 'gbp', mode: o.mode || '',
      email: d.email || '', name: d.name || '', phone: d.phone || '', businessName: d.business_name || '',
      stripeCustomer: typeof o.customer === 'string' ? o.customer : '', summary: `Paid for ${o.metadata?.product || 'a service'}`,
    };
  }
  if (event?.type === 'invoice.payment_failed') {
    return {
      kind: 'payment_failed', id: o.id, ref: '', createdAt: new Date().toISOString(), product: o.lines?.data?.[0]?.metadata?.product || '',
      amountPence: o.amount_due ?? 0, currency: o.currency || 'gbp', email: o.customer_email || '', name: o.customer_name || '',
      summary: 'A subscription payment failed. Stripe will retry; follow up with the customer.',
    };
  }
  return null;
}
