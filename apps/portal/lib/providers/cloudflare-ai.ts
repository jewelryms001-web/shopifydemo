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

/** Reference + prompt (img2img). Runway SD1.5 img2img is blocked on many free accounts — default SDXL. */
export function cloudflareImageModel(): string {
  return (
    process.env.CLOUDFLARE_AI_IMAGE_MODEL?.trim() ||
    '@cf/bytedance/stable-diffusion-xl-lightning'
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
  '@cf/bytedance/stable-diffusion-xl-lightning',
  '@cf/stabilityai/stable-diffusion-xl-base-1.0',
  '@cf/runwayml/stable-diffusion-v1-5-img2img',
];

/** Models that accept image_b64 + strength (not only names containing img2img). */
export function modelAcceptsReferenceImage(model: string): boolean {
  return /img2img|inpaint|stable-diffusion-xl|stable-diffusion-v1-5|flux-2|dreamshaper/i.test(
    model,
  );
}

export function cloudflareReferenceModelCandidates(): string[] {
  const primary = cloudflareImageModel();
  const extra = (process.env.CLOUDFLARE_AI_IMAGE_FALLBACKS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const m of [primary, ...extra, ...DEFAULT_REFERENCE_MODELS]) {
    if (m && modelAcceptsReferenceImage(m) && !out.includes(m)) out.push(m);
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

function isAccessDeniedError(message: string): boolean {
  return /not allowed to access|7000|no route for that uri/i.test(message);
}

function buildBody(opts: {
  prompt: string;
  referenceImage?: Buffer;
  model: string;
}): Record<string, unknown> {
  const body: Record<string, unknown> = {
    prompt: opts.prompt.slice(0, 2000),
  };

  const useRef = opts.referenceImage?.length && modelAcceptsReferenceImage(opts.model);
  if (useRef && opts.referenceImage) {
    // SDXL expects the `image` byte tensor; some models also accept image_b64.
    body.image = Array.from(new Uint8Array(opts.referenceImage));
    body.image_b64 = opts.referenceImage.toString('base64');
    body.strength = Number(process.env.CLOUDFLARE_IMG2IMG_STRENGTH || 0.55) || 0.55;
    body.num_steps = Number(process.env.CLOUDFLARE_AI_STEPS || 20) || 20;
    body.guidance = Number(process.env.CLOUDFLARE_AI_GUIDANCE || 7.5) || 7.5;
    if (/stable-diffusion-xl|flux-2/i.test(opts.model)) {
      body.width = Number(process.env.CLOUDFLARE_AI_WIDTH || 1024) || 1024;
      body.height = Number(process.env.CLOUDFLARE_AI_HEIGHT || 1024) || 1024;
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
    let lastErr = 'No reference-capable Cloudflare model configured';
    for (const model of candidates) {
      const body = buildBody({ ...opts, model });
      if (!body.image_b64) continue;
      try {
        return await runModel(model, body);
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        lastErr = `${model}: ${message}`;
        if (!isAccessDeniedError(message)) throw e;
      }
    }
    throw new Error(
      `${lastErr}. Try CLOUDFLARE_AI_IMAGE_MODEL=@cf/bytedance/stable-diffusion-xl-lightning on Render (Runway img2img is often blocked on free accounts).`,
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
