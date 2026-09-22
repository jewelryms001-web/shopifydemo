import { NextResponse } from 'next/server';
import { getLatestProduct } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET() {
  const product = getLatestProduct();
  return NextResponse.json({ product: product ?? null });
}
