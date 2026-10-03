import { normalizeProductUrl } from './sheet-to-product';

export function n8nWebhookConfigured() {
  return Boolean(process.env.N8N_WEBHOOK_URL?.trim());
}

/** Fire n8n Webhook Trigger — no n8n REST API key required. */
export async function triggerN8nProductUrl(productUrl: string, jobId: string) {
  const url = process.env.N8N_WEBHOOK_URL?.trim();
  if (!url) throw new Error('N8N_WEBHOOK_URL not set');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const secret = process.env.N8N_WEBHOOK_SECRET?.trim();
  if (secret) headers['X-Portal-Secret'] = secret;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      job_id: jobId,
      // Match the sheet cell written by prepareSheetRowForProductUrl (no hash; stable query).
      product_url: normalizeProductUrl(productUrl),
      source: 'portal',
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`n8n webhook HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`);
  }

  return { sentAt: new Date().toISOString() };
}

export function n8nExecutionsDashboardUrl() {
  const explicit = process.env.N8N_EXECUTIONS_URL?.trim();
  if (explicit) return explicit;
  const webhook = process.env.N8N_WEBHOOK_URL?.trim();
  if (!webhook) return null;
  try {
    const u = new URL(webhook);
    if (u.hostname.includes('.app.n8n.cloud')) {
      return `https://${u.hostname}/home/executions`;
    }
  } catch {
    /* ignore */
  }
  return null;
}
