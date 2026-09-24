import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { cookies } from 'next/headers';

export const QA_SESSION_COOKIE = 'portal_qa_session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 14;

function sessionSecret() {
  const s =
    process.env.PORTAL_SESSION_SECRET?.trim() ||
    process.env.N8N_WEBHOOK_SECRET?.trim();
  if (!s && process.env.NODE_ENV === 'production') {
    throw new Error('PORTAL_SESSION_SECRET must be set in production');
  }
  return s || 'dev-only-insecure-session-secret';
}

function sign(body: string) {
  return crypto.createHmac('sha256', sessionSecret()).update(body).digest('base64url');
}

export function encodeQaSession(userId: string) {
  const exp = Date.now() + SESSION_MAX_AGE_SEC * 1000;
  const body = Buffer.from(JSON.stringify({ userId, exp }), 'utf8').toString('base64url');
  return `${body}.${sign(body)}`;
}

export function decodeQaSession(token: string | undefined): { userId: string } | null {
  if (!token) return null;
  const dot = token.indexOf('.');
  if (dot < 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!body || sign(body) !== sig) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      userId: string;
      exp: number;
    };
    if (!data.userId || data.exp < Date.now()) return null;
    return { userId: data.userId };
  } catch {
    return null;
  }
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, passwordHash: string) {
  return bcrypt.compare(password, passwordHash);
}

export async function getSessionUserId(): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(QA_SESSION_COOKIE)?.value;
  return decodeQaSession(raw)?.userId ?? null;
}

export function sessionCookieOptions(value: string) {
  return {
    name: QA_SESSION_COOKIE,
    value,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SEC,
  };
}

export function clearSessionCookieOptions() {
  return {
    name: QA_SESSION_COOKIE,
    value: '',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  };
}
