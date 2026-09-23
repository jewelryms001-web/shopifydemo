import { NextResponse } from 'next/server';
import { getIntegrationMode } from '@/lib/integration';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json({ mode: getIntegrationMode() });
}
