import { NextResponse } from 'next/server';
import { imageHostConfigured, uploadHostedImage } from '@/lib/image-host';
import { imgbbConfigured } from '@/lib/imgbb';
import {
  MODEL_FACE_AUDIENCE_LABELS,
  MODEL_FACE_AUDIENCES,
  parseModelFaceAudience,
} from '@/lib/model-face-audience';
import { httpErrorFromUnknown } from '@/lib/api-error';
import { createModelFace, listModelFaces, modelFacesDbConfigured } from '@/lib/model-faces-pg';
import { parsePublicImageUrl } from '@/lib/public-image-url';
import { aiViewsProviderStatus } from '@/lib/ai-views-provider';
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
      imgbbConfigured: imageHostConfigured(),
      imageStorageBackend: imageHostConfigured() ? 'ok' : 'missing',
      aiViews: aiViewsProviderStatus(),
      modelFaceSelection:
        'Per run: sheet column Model face ID if set; else default face for Target audience (Men/Women/Kids/Unisex) from Connect; else FAILED:NO_MODEL_FACE.',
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
  const imageUrl = parsePublicImageUrl(form.get('imageUrl'));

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
  const hasFile =
    fileEntry &&
    typeof fileEntry !== 'string' &&
    typeof (fileEntry as Blob).arrayBuffer === 'function';

  if (!imageUrl && !hasFile) {
    return NextResponse.json(
      {
        error:
          'Provide an image file or paste a public image URL (e.g. from imgbb.com after uploading in your browser).',
      },
      { status: 400 },
    );
  }

  try {
    const refThreeQuarterUrl = parsePublicImageUrl(form.get('refThreeQuarterUrl'));
    const refSideUrl = parsePublicImageUrl(form.get('refSideUrl'));
    const refMaterialUrl = parsePublicImageUrl(form.get('refMaterialUrl'));

    if (imageUrl) {
      const face = await createModelFace({
        audience,
        name,
        imgbbUrl: imageUrl,
        imgbbDisplayUrl: imageUrl,
        imgbbDeleteUrl: null,
        refThreeQuarterUrl,
        refSideUrl,
        refMaterialUrl,
        rightsConfirmed: true,
        isDefault,
      });
      return NextResponse.json({ face }, { status: 201 });
    }

    if (!imageHostConfigured()) {
      return NextResponse.json(
        {
          error:
            'Set CLOUDINARY_URL on Render for file uploads, or paste a public image URL (ImgBB direct link from your browser).',
          code: 'STORAGE_NOT_CONFIGURED',
        },
        { status: 503 },
      );
    }

    const fileBlob = fileEntry as Blob;
    if (fileBlob.size === 0) {
      return NextResponse.json({ error: 'file is empty' }, { status: 400 });
    }

    const buf = Buffer.from(await fileBlob.arrayBuffer());
    const safeName = `${audience}-${name}`.replace(/[^\w.-]+/g, '_').slice(0, 80);
    const hostedUrl = await uploadHostedImage(buf, `face-${safeName}`);

    const face = await createModelFace({
      audience,
      name,
      imgbbUrl: hostedUrl,
      imgbbDisplayUrl: hostedUrl,
      imgbbDeleteUrl: null,
      refThreeQuarterUrl,
      refSideUrl,
      refMaterialUrl,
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
