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

/** Reference + prompt (img2img). Lightning is txt2img-only on Workers AI — use SDXL base. */
export function cloudflareImageModel(): string {
  return (
    process.env.CLOUDFLARE_AI_IMAGE_MODEL?.trim() ||
    '@cf/stabilityai/stable-diffusion-xl-base-1.0'
  );
}

/** Prompt-only fallback when no reference bytes */
export function cloudflareTextImageModel(): string {
  return (
    process.env.CLOUDFLARE_AI_TEXT_MODEL?.trim() ||
    '@cf/black-forest-labs/flux-1-schnell'
  );
}

const DEFAULT_REFERENCE_MODELS = [
  '@cf/stabilityai/stable-diffusion-xl-base-1.0',
  '@cf/runwayml/stable-diffusion-v1-5-img2img',
];

/** True when Workers AI exposes an image/reference input for this model id. */
export function modelSupportsImg2Img(model: string): boolean {
  const id = model.trim().toLowerCase();
  if (!id) return false;
  // Documented txt2img-only on CF (OpenAPI lists image_b64 but runtime has no image tensor).
  if (id.includes('lightning') || id.includes('flux-1-schnell')) return false;
  if (/img2img|inpaint/.test(id)) return true;
  if (id.includes('stable-diffusion-xl-base')) return true;
  if (id.includes('dreamshaper')) return true;
  return false;
}

export function cloudflareReferenceModelCandidates(): string[] {
  const primary = cloudflareImageModel();
  const extra = (process.env.CLOUDFLARE_AI_IMAGE_FALLBACKS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const m of [primary, ...extra, ...DEFAULT_REFERENCE_MODELS]) {
    if (m && modelSupportsImg2Img(m) && !out.includes(m)) out.push(m);
  }
  return out;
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

function shouldTryNextModel(message: string): boolean {
  return (
    /not allowed to access|7000|no route for that uri/i.test(message) ||
    /model input is not valid|not present in the model|input tensor/i.test(message)
  );
}

function buildBody(opts: {
  prompt: string;
  referenceImage?: Buffer;
  model: string;
}): Record<string, unknown> {
  const body: Record<string, unknown> = {
    prompt: opts.prompt.slice(0, 2000),
  };

  const useRef =
    opts.referenceImage?.length && modelSupportsImg2Img(opts.model);
  if (useRef && opts.referenceImage) {
    body.image_b64 = opts.referenceImage.toString('base64');
    body.strength = Number(process.env.CLOUDFLARE_IMG2IMG_STRENGTH || 0.55) || 0.55;
    body.num_steps = Number(process.env.CLOUDFLARE_AI_STEPS || 20) || 20;
    body.guidance = Number(process.env.CLOUDFLARE_AI_GUIDANCE || 7.5) || 7.5;
    if (/stable-diffusion-xl-base/i.test(opts.model)) {
      body.width = Number(process.env.CLOUDFLARE_AI_WIDTH || 1024) || 1024;
      body.height = Number(process.env.CLOUDFLARE_AI_HEIGHT || 1024) || 1024;
    }
    if (/img2img/i.test(opts.model)) {
      body.image = Array.from(new Uint8Array(opts.referenceImage));
    }
  }

  return body;
}

async function runModel(model: string, body: Record<string, unknown>): Promise<Buffer> {
  const token = cloudflareApiToken();
  const res = await fetch(runUrl(model), {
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
      errors?: { message?: string; code?: number }[];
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

export async function cloudflareGenerateImage(opts: {
  prompt: string;
  referenceImage?: Buffer;
}): Promise<Buffer> {
  const token = cloudflareApiToken();
  if (!token || !cloudflareAccountId()) {
    throw new Error('CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN required');
  }

  const hasRef = Boolean(opts.referenceImage?.length);

  if (hasRef && opts.referenceImage) {
    const candidates = cloudflareReferenceModelCandidates();
    if (!candidates.length) {
      throw new Error(
        'No img2img Cloudflare model configured. Set CLOUDFLARE_AI_IMAGE_MODEL=@cf/stabilityai/stable-diffusion-xl-base-1.0 (SDXL Lightning is text-only — no reference image).',
      );
    }
    let lastErr = 'No reference-capable Cloudflare model succeeded';
    for (const model of candidates) {
      const body = buildBody({ ...opts, model });
      if (!body.image_b64) continue;
      try {
        return await runModel(model, body);
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        lastErr = `${model}: ${message}`;
        if (!shouldTryNextModel(message)) throw e;
      }
    }
    throw new Error(
      `${lastErr}. Use CLOUDFLARE_AI_IMAGE_MODEL=@cf/stabilityai/stable-diffusion-xl-base-1.0 — not SDXL Lightning (reference image unsupported).`,
    );
  }

  const activeModel = cloudflareTextImageModel();
  return runModel(activeModel, buildBody({ ...opts, model: activeModel }));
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
