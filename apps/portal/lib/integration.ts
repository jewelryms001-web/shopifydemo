import { postgresConfigured } from './jobs-pg';
import { n8nWebhookConfigured } from './n8n-webhook';
import { sheetsConfigured } from './google-sheets';

export type IntegrationMode = 'n8n' | 'demo';

export function getIntegrationMode(): IntegrationMode {
  if (postgresConfigured() && n8nWebhookConfigured() && sheetsConfigured()) {
    return 'n8n';
  }
  return 'demo';
}
