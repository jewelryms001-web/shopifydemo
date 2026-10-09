import { NextResponse } from 'next/server';
import {
  deleteModelFace,
  getModelFaceById,
  updateModelFace,
  modelFacesDbConfigured,
} from '@/lib/model-faces-pg';
import { getSessionUserId } from '@/lib/qa-auth';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  if (!modelFacesDbConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  const face = await getModelFaceById(id);
  if (!face) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ face });
}

export async function PATCH(req: Request, { params }: Params) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in to manage model faces.' }, { status: 401 });
  }
  const { id } = await params;
  if (!modelFacesDbConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }

  let body: {
    name?: string;
    rightsConfirmed?: boolean;
    isDefault?: boolean;
    refThreeQuarterUrl?: string | null;
    refSideUrl?: string | null;
    refMaterialUrl?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const face = await updateModelFace(id, {
    name: body.name !== undefined ? String(body.name) : undefined,
    rightsConfirmed: body.rightsConfirmed,
    isDefault: body.isDefault,
    refThreeQuarterUrl: body.refThreeQuarterUrl,
    refSideUrl: body.refSideUrl,
    refMaterialUrl: body.refMaterialUrl,
  });
  if (!face) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ face });
}

export async function DELETE(_req: Request, { params }: Params) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in to manage model faces.' }, { status: 401 });
  }
  const { id } = await params;
  if (!modelFacesDbConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  const ok = await deleteModelFace(id);
  if (!ok) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
