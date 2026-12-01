// Every setting comes from the Static Web App's environment variables
// (Azure portal > accountapoint-concierge > Settings > Environment variables).
// No secret lives in the code.
const env = process.env;

export const config = {
  model: env.CONCIERGE_MODEL || 'claude-opus-5-5',
  // Chat replies: "low" keeps answers quick. Raise to "medium" if answer quality drops.
  effort: env.CONCIERGE_EFFORT || 'low',
  maxToolRounds: Number(env.CONCIERGE_MAX_TOOL_ROUNDS || 6),
  offerUrl: env.OFFER_URL || 'https://www.accountapoint-ai.com/api/offer',
  onboardingUrl: env.ONBOARDING_URL || 'https://www.accountapoint-ai.com/onboarding.html',
  bookingUrl: env.BOOKING_URL || '',
  contactEmail: env.CONTACT_EMAIL || 'info@accountapoint-ai.com',
  tablesConnection: env.AZURE_TABLES_CONNECTION || '',
  // Optional: a Make, n8n or HubSpot workflow URL that receives each new lead as JSON.
  leadWebhookUrl: env.LEAD_WEBHOOK_URL || '',
  // Optional: a HubSpot private app token (scope crm.objects.contacts.write). Leads become HubSpot contacts.
  hubspotToken: env.HUBSPOT_TOKEN || '',
  rateLimitPerMinute: Number(env.RATE_LIMIT_PER_MINUTE || 12),
};
