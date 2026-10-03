/** Cloudflare Workers AI — free Neurons tier; img2img with reference image. */

import { mimeFromBuffer } from '../image-bytes';

export function cloudflareAccountId(): string {
  return process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || '';
}

export function cloudflareApiToken(): string {
  return (
    process.env.CLOUDFLARE_API_TOKEN?.trim() ||
    process.env.CLOUDFLARE_AI_API_TOKEN?.trim() ||
    ''
  );
}

export function cloudflareConfigured(): boolean {
  return Boolean(cloudflareAccountId() && cloudflareApiToken());
}

/** img2img — product / face reference + prompt */
export function cloudflareImageModel(): string {
  return (
    process.env.CLOUDFLARE_AI_IMAGE_MODEL?.trim() ||
    '@cf/runwayml/stable-diffusion-v1-5-img2img'
  );
}

/** Prompt-only fallback when no reference bytes */
export function cloudflareTextImageModel(): string {
  return (
    process.env.CLOUDFLARE_AI_TEXT_MODEL?.trim() ||
    '@cf/black-forest-labs/flux-1-schnell'
  );
}

function isImg2ImgModel(model: string): boolean {
  return /img2img|inpaint/i.test(model);
}

/** Cloudflare routes model ids as path segments — do not encode `/` in the model slug. */
function runUrl(model: string): string {
  const accountId = cloudflareAccountId().trim();
  const modelPath = model.trim();
  if (!accountId || !modelPath) {
    throw new Error('CLOUDFLARE_ACCOUNT_ID and model id required');
  }
  if (modelPath.includes('..') || modelPath.includes('?')) {
    throw new Error('Invalid Cloudflare model id');
  }
  return `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${modelPath}`;
}

export async function cloudflareGenerateImage(opts: {
  prompt: string;
  referenceImage?: Buffer;
}): Promise<Buffer> {
  const token = cloudflareApiToken();
  if (!token || !cloudflareAccountId()) {
    throw new Error('CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN required');
  }

  const model = cloudflareImageModel();
  const useRef = opts.referenceImage?.length && isImg2ImgModel(model);
  const activeModel = useRef ? model : cloudflareTextImageModel();

  const body: Record<string, unknown> = {
    prompt: opts.prompt.slice(0, 2000),
  };

  if (useRef && opts.referenceImage) {
    body.image_b64 = opts.referenceImage.toString('base64');
    body.strength = Number(process.env.CLOUDFLARE_IMG2IMG_STRENGTH || 0.55) || 0.55;
    body.num_steps = Number(process.env.CLOUDFLARE_AI_STEPS || 20) || 20;
    body.guidance = Number(process.env.CLOUDFLARE_AI_GUIDANCE || 7.5) || 7.5;
  }

  const res = await fetch(runUrl(activeModel), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  });

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = (await res.json()) as {
      success?: boolean;
      errors?: { message?: string }[];
      result?: { image?: string };
    };
    if (!res.ok || json.success === false) {
      const msg =
        json.errors?.[0]?.message ||
        JSON.stringify(json.errors || json).slice(0, 300) ||
        `Cloudflare AI HTTP ${res.status}`;
      throw new Error(msg);
    }
    const b64 = json.result?.image;
    if (b64) return Buffer.from(b64, 'base64');
    throw new Error('Cloudflare AI: JSON response without image');
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text.slice(0, 300) || `Cloudflare AI HTTP ${res.status}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error('Cloudflare AI: empty image body');
  if (buf[0] === 0x7b) {
    throw new Error(`Cloudflare AI error: ${buf.toString('utf8').slice(0, 200)}`);
  }
  return buf;
}

/** Cheap connectivity check (text-to-image, small). */
export async function cloudflarePing(): Promise<string> {
  const buf = await cloudflareGenerateImage({
    prompt: 'solid grey square',
    referenceImage: undefined,
  });
  const mime = mimeFromBuffer(buf);
  return `model=${cloudflareTextImageModel()} bytes=${buf.length} mime=${mime}`;
}
