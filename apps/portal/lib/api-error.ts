/** Map thrown errors to HTTP status + safe client message. */
export function httpErrorFromUnknown(e: unknown): { status: number; error: string; code?: string } {
  const message = e instanceof Error ? e.message : String(e);
  const code =
    e && typeof e === 'object' && 'code' in e
      ? String((e as { code: string }).code)
      : undefined;

  if (
    code === 'P2021' ||
    /model_faces|does not exist/i.test(message) ||
    /relation.*does not exist/i.test(message)
  ) {
    return {
      status: 503,
      code: code || 'P2021',
      error:
        'Postgres is missing the model_faces table. On Render, redeploy the portal so `prisma migrate deploy` runs (migration 20251003143000_model_faces).',
    };
  }

  if (/forbidden to use this website|ImgBB blocked uploads/i.test(message)) {
    return { status: 502, error: message, code: 'IMGBB_FORBIDDEN' };
  }

  if (/IMGBB|ImgBB/i.test(message)) {
    return { status: 502, error: message, code: 'IMGBB' };
  }

  if (/Invalid API key|invalid api key/i.test(message)) {
    return {
      status: 502,
      code: 'IMGBB',
      error: 'ImgBB rejected the API key — check IMGBB_API_KEY on Render (plain key only, no quotes).',
    };
  }

  return { status: 500, error: message || 'Request failed', code };
}
