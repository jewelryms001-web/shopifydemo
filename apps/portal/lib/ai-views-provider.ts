/** Which backend generates AI product views (OpenAI vs zero-cost mock for pipeline tests). */

export type AiViewsProvider = 'openai' | 'mock';

export function aiViewsProvider(): AiViewsProvider {
  const raw = process.env.PORTAL_AI_VIEWS_PROVIDER?.trim().toLowerCase();
  if (raw === 'mock' || raw === 'test' || raw === 'stub') return 'mock';
  return 'openai';
}

export function aiProductViewsConfigured(): boolean {
  if (process.env.PORTAL_AI_VIEWS_ENABLED === 'false') return false;
  if (aiViewsProvider() === 'mock') return true;
  return Boolean(process.env.OPENAI_API_KEY?.trim()) && Boolean(process.env.IMGBB_API_KEY?.trim());
}
