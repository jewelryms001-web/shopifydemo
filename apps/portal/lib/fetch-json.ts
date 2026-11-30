/** Parse fetch bodies without throwing opaque "Unexpected end of JSON input". */
export async function readJsonResponse<T = Record<string, unknown>>(
  res: Response,
): Promise<T> {
  const text = await res.text();
  if (!text.trim()) {
    throw new Error(
      res.ok
        ? `Server returned an empty response (HTTP ${res.status}). Stop waiting and Run again, or wait for the row to update.`
        : `Request failed with an empty body (HTTP ${res.status}). Render or Google Sheets may have timed out — check portal logs and retry.`,
    );
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    const preview = text.slice(0, 160).replace(/\s+/g, ' ');
    throw new Error(
      `Server did not return JSON (HTTP ${res.status}): ${preview}${text.length > 160 ? '…' : ''}`,
    );
  }
}
