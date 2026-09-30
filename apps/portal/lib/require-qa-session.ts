import { NextResponse } from 'next/server';
import { getSessionUserId } from './qa-auth';

/** Returns QA user id, or a 401 JSON response to return from the route handler. */
export async function requireQaSession(): Promise<string | NextResponse> {
  const qaUserId = await getSessionUserId();
  if (!qaUserId) {
    return NextResponse.json({ error: 'Sign in to use this feature.' }, { status: 401 });
  }
  return qaUserId;
}

export function isQaAuthFailure(result: string | NextResponse): result is NextResponse {
  return result instanceof NextResponse;
}
