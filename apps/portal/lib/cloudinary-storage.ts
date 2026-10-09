import { createHash } from 'crypto';
import { mimeFromBuffer } from './image-bytes';

export type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
};

/** Dashboard copy sometimes includes literal `<` `>` around key/secret — strip them. */
function unwrapCloudinaryCredential(value: string): string {
  let v = value.trim();
  if (v.startsWith('<') && v.endsWith('>') && v.length > 2) {
    v = v.slice(1, -1).trim();
  }
  return v;
}

function parseCloudinaryUrl(raw: string): Partial<CloudinaryConfig> | null {
  const s = raw.trim();
  const m = /^cloudinary:\/\/([^:]+):([^@]+)@([^/?]+)/i.exec(s);
  if (!m) return null;
  return {
    apiKey: unwrapCloudinaryCredential(m[1]),
    apiSecret: unwrapCloudinaryCredential(m[2]),
    cloudName: unwrapCloudinaryCredential(m[3]),
  };
}

export function cloudinaryConfig(): CloudinaryConfig | null {
  const fromUrl = process.env.CLOUDINARY_URL?.trim()
    ? parseCloudinaryUrl(process.env.CLOUDINARY_URL)
    : null;

  const cloudName = unwrapCloudinaryCredential(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() || fromUrl?.cloudName || '',
  );
  const apiKey = unwrapCloudinaryCredential(
    process.env.CLOUDINARY_API_KEY?.trim() || fromUrl?.apiKey || '',
  );
  const apiSecret = unwrapCloudinaryCredential(
    process.env.CLOUDINARY_API_SECRET?.trim() || fromUrl?.apiSecret || '',
  );
  const folder =
    process.env.CLOUDINARY_FOLDER?.trim() || 'shopify-portal-ai-views';

  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret, folder };
}

export function cloudinaryConfigured(): boolean {
  return cloudinaryConfig() !== null;
}

function signUploadParams(params: Record<string, string>, apiSecret: string): string {
  const sorted = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('sha1').update(sorted + apiSecret).digest('hex');
}

/** Upload image bytes; returns HTTPS URL for sheet / Shopify. */
export async function uploadToCloudinary(
  imageBytes: Buffer,
  opts?: { name?: string },
): Promise<{ url: string; publicId: string }> {
  const cfg = cloudinaryConfig();
  if (!cfg) {
    throw new Error(
      'Cloudinary not configured — set CLOUDINARY_URL or CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET',
    );
  }

  const mime = mimeFromBuffer(imageBytes);
  const b64 = imageBytes.toString('base64');
  const dataUri = `data:${mime};base64,${b64}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const publicIdBase = (opts?.name || 'ai-view')
    .replace(/[^\w.-]+/g, '_')
    .slice(0, 80);

  const signParams: Record<string, string> = {
    folder: cfg.folder,
    public_id: `${publicIdBase}-${timestamp}`,
    timestamp,
  };
  const signature = signUploadParams(signParams, cfg.apiSecret);

  const form = new FormData();
  form.append('file', dataUri);
  form.append('api_key', cfg.apiKey);
  form.append('timestamp', timestamp);
  form.append('signature', signature);
  form.append('folder', cfg.folder);
  form.append('public_id', signParams.public_id);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`;
  const res = await fetch(endpoint, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(120_000),
  });

  const json = (await res.json()) as {
    secure_url?: string;
    url?: string;
    public_id?: string;
    error?: { message?: string };
  };

  if (!res.ok || json.error?.message) {
    throw new Error(json.error?.message || `Cloudinary HTTP ${res.status}`);
  }

  const url = json.secure_url || json.url;
  if (!url) throw new Error('Cloudinary upload returned no URL');
  return { url, publicId: json.public_id || signParams.public_id };
}
