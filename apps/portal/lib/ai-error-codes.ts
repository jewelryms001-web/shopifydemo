export type AiTestResultCode =
  | 'SUCCESS'
  | 'NOT_CONFIGURED'
  | 'INVALID_KEY'
  | 'BILLING_REQUIRED'
  | 'QUOTA_EXCEEDED'
  | 'MODEL_UNAVAILABLE'
  | 'IMGBB_ERROR'
  | 'TIMEOUT'
  | 'UNKNOWN';

export function classifyAiError(message: string): AiTestResultCode {
  const m = message.toLowerCase();
  if (/not set|missing|not configured/i.test(m)) return 'NOT_CONFIGURED';
  if (/invalid.*key|unauthorized|401|authentication/i.test(m)) return 'INVALID_KEY';
  if (
    /requires credit|insufficient credit|billing|payment|add credit|top up|purchase api/i.test(m)
  ) {
    return 'BILLING_REQUIRED';
  }
  if (/quota exceeded|rate limit|limit:\s*0|too many requests|429/i.test(m)) {
    return 'QUOTA_EXCEEDED';
  }
  if (/no longer available|not found|does not exist|deprecated|invalid model/i.test(m)) {
    return 'MODEL_UNAVAILABLE';
  }
  if (/imgbb|forbidden to use this website|cloudinary/i.test(m)) return 'IMGBB_ERROR';
  if (/timed out|timeout/i.test(m)) return 'TIMEOUT';
  return 'UNKNOWN';
}
