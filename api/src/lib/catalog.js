// What the concierge can offer: Accountapoint's own services (read live from the main
// site's price feed, with a built-in fallback) and partner offers (partners.json).
import { readFileSync } from 'node:fs';
import { config } from './config.js';

const partnerFile = new URL('./partners.json', import.meta.url);

// Built-in copy of the main site's prices, used only if the live feed can't be reached.
const FALLBACK_SERVICES = [
  { product_key: 'formation', label: 'Company formation', amount_pence: 24900, billing: 'one_off', status: 'confirmed' },
  { product_key: 'plan_launch', label: 'Launch plan', amount_pence: 10900, billing: 'monthly', status: 'option' },
  { product_key: 'plan_employer', label: 'Employer plan', amount_pence: 4500, billing: 'monthly', status: 'option' },
  { product_key: 'payroll_payslip', label: 'Payroll, per payslip', amount_pence: 200, billing: 'per_payslip', status: 'option' },
  { product_key: 'plan_growth', label: 'Growth plan', amount_pence: 24400, billing: 'monthly', status: 'option' },
  { product_key: 'addon_books', label: 'Bookkeeping and VAT', amount_pence: 14900, billing: 'monthly', status: 'option' },
  { product_key: 'account_card', label: 'Business account and Visa card', amount_pence: 1499, billing: 'monthly', status: 'option' },
];

const BILLING_WORDS = { one_off: 'one-off', monthly: 'a month', per_payslip: 'per payslip' };

let serviceCache = { at: 0, items: null };

export function formatPrice(item) {
  const pounds = (item.amount_pence / 100).toFixed(2).replace(/\.00$/, '');
  const price = `£${pounds} ${BILLING_WORDS[item.billing] || ''}`.trim();
  return item.status === 'confirmed' ? price : `from ${price} (to be confirmed)`;
}

export async function getServices(fetchImpl = fetch) {
  if (serviceCache.items && Date.now() - serviceCache.at < 10 * 60 * 1000) return serviceCache.items;
  let items = FALLBACK_SERVICES;
  try {
    const res = await fetchImpl(config.offerUrl, { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const body = await res.json();
      if (Array.isArray(body.items) && body.items.length) items = body.items.filter((i) => i.status !== 'hidden');
    }
  } catch {
    // Keep the built-in prices; the main site's feed is optional.
  }
  serviceCache = { at: Date.now(), items };
  return items;
}

export function resetServiceCache() {
  serviceCache = { at: 0, items: null };
}

export function loadPartners() {
  return JSON.parse(readFileSync(partnerFile, 'utf8')).partners;
}

export function livePartners(partners = loadPartners()) {
  return partners.filter((p) => p.status === 'live' && /^https:\/\//.test(p.url));
}

export function findLivePartner(id, partners = loadPartners()) {
  return livePartners(partners).find((p) => p.id === id) || null;
}
