// Every setting comes from the Static Web App's environment variables
// (Azure portal > accountapoint-concierge > Settings > Environment variables).
// No secret lives in the code.
const env = process.env;

export const config = {
  model: env.CONCIERGE_MODEL || 'claude-opus-5-5',
  // Chat replies: "low" keeps answers quick. Raise to "medium" if answer quality drops.
  effort: env.CONCIERGE_EFFORT || 'low',
  maxToolRounds: Number(env.CONCIERGE_MAX_TOOL_ROUNDS || 6),
  // The original back end (portal, sign-up, price feed) keeps running on the old Static Web App.
  legacyOrigin: (env.LEGACY_ORIGIN || 'https://happy-coast-063a0dc10.4.azurestaticapps.net').replace(/\/$/, ''),
  offerUrl: env.OFFER_URL || `${(env.LEGACY_ORIGIN || 'https://happy-coast-063a0dc10.4.azurestaticapps.net').replace(/\/$/, '')}/api/offer`,
  onboardingUrl: env.ONBOARDING_URL || '/onboarding.html',
  bookingUrl: env.BOOKING_URL || '',
  contactEmail: env.CONTACT_EMAIL || 'info@accountapoint-ai.com',
  tablesConnection: env.AZURE_TABLES_CONNECTION || '',
  // Optional: a Make, n8n or HubSpot workflow URL that receives each new lead as JSON.
  leadWebhookUrl: env.LEAD_WEBHOOK_URL || '',
  // Optional: a HubSpot private app token (scope crm.objects.contacts.write). Leads become HubSpot contacts.
  hubspotToken: env.HUBSPOT_TOKEN || '',
  // Stripe: a restricted or secret key (Checkout Sessions write), the webhook signing secret,
  // and optional Price ids per product as JSON, e.g. {"plan_employer":"price_123"}.
  stripeKey: env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
  stripePrices: env.STRIPE_PRICES || '',
  // The public address of this app, used for Stripe's return links.
  siteUrl: (env.SITE_URL || '').replace(/\/$/, ''),
  // Shown as a required tick-box at checkout once a terms page exists.
  termsUrl: env.TERMS_URL || '',
  rateLimitPerMinute: Number(env.RATE_LIMIT_PER_MINUTE || 12),
};
