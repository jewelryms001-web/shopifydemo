import { NextResponse } from 'next/server';
import { imgbbConfigured, uploadToImgbb } from '@/lib/imgbb';
import {
  MODEL_FACE_AUDIENCE_LABELS,
  MODEL_FACE_AUDIENCES,
  parseModelFaceAudience,
} from '@/lib/model-face-audience';
import { httpErrorFromUnknown } from '@/lib/api-error';
import { createModelFace, listModelFaces, modelFacesDbConfigured } from '@/lib/model-faces-pg';
import { getSessionUserId } from '@/lib/qa-auth';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET() {
  if (!modelFacesDbConfigured()) {
    return NextResponse.json(
      { error: 'DATABASE_URL not set — model faces require Postgres', configured: false },
      { status: 503 },
    );
  }
  try {
    const faces = await listModelFaces();
    const byAudience = Object.fromEntries(
      MODEL_FACE_AUDIENCES.map((a) => [a, faces.filter((f) => f.audience === a)]),
    );
    return NextResponse.json({
      configured: true,
      imgbbConfigured: imgbbConfigured(),
      audiences: MODEL_FACE_AUDIENCES.map((a) => ({
        id: a,
        label: MODEL_FACE_AUDIENCE_LABELS[a],
        faces: byAudience[a],
      })),
      faces,
    });
  } catch (e) {
    console.error('GET /api/model-faces', e);
    const err = httpErrorFromUnknown(e);
    return NextResponse.json({ error: err.error, code: err.code }, { status: err.status });
  }
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in to manage model faces.' }, { status: 401 });
  }
  if (!modelFacesDbConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  if (!imgbbConfigured()) {
    return NextResponse.json(
      { error: 'Set IMGBB_API_KEY on the portal (Render env) before uploading faces.' },
      { status: 503 },
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Expected multipart form with image file' }, { status: 400 });
  }

  const audience = parseModelFaceAudience(form.get('audience'));
  const name = String(form.get('name') || '').trim();
  const rightsConfirmed = String(form.get('rightsConfirmed') || '').toLowerCase() === 'true';
  const isDefault = String(form.get('isDefault') || '').toLowerCase() === 'true';
  const fileEntry = form.get('file');

  if (!audience) {
    return NextResponse.json(
      { error: 'audience must be men, women, kids, or unisex' },
      { status: 400 },
    );
  }
  if (!name) {
    return NextResponse.json({ error: 'name is required' }, { status: 400 });
  }
  if (!rightsConfirmed) {
    return NextResponse.json(
      { error: 'Confirm you have rights to use this face (rightsConfirmed=true)' },
      { status: 400 },
    );
  }
  if (
    !fileEntry ||
    typeof fileEntry === 'string' ||
    typeof (fileEntry as Blob).arrayBuffer !== 'function'
  ) {
    return NextResponse.json({ error: 'file is required (jpeg/png/webp)' }, { status: 400 });
  }
  const fileBlob = fileEntry as Blob;
  if (fileBlob.size === 0) {
    return NextResponse.json({ error: 'file is empty' }, { status: 400 });
  }

  try {
    const buf = Buffer.from(await fileBlob.arrayBuffer());
    const safeName = `${audience}-${name}`.replace(/[^\w.-]+/g, '_').slice(0, 80);
    const uploaded = await uploadToImgbb(buf, { name: safeName });

    const face = await createModelFace({
      audience,
      name,
      imgbbUrl: uploaded.url,
      imgbbDisplayUrl: uploaded.displayUrl,
      imgbbDeleteUrl: uploaded.deleteUrl,
      rightsConfirmed: true,
      isDefault,
    });

    return NextResponse.json({ face }, { status: 201 });
  } catch (e) {
    console.error('POST /api/model-faces', e);
    const err = httpErrorFromUnknown(e);
    return NextResponse.json({ error: err.error, code: err.code }, { status: err.status });
  }
}
