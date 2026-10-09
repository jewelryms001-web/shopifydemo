/** Portal-side ImgBB uploads (model face library). Product-run Photoroom still uses n8n ImgBB today. */

export function imgbbApiKey(): string {
  let key = process.env.IMGBB_API_KEY?.trim() || '';
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }
  return key;
}

export function imgbbConfigured(): boolean {
  return Boolean(imgbbApiKey());
}

export type ImgbbUploadResult = {
  url: string;
  displayUrl: string;
  deleteUrl: string | null;
  id: string | null;
};

type ImgbbApiResponse = {
  success?: boolean;
  data?: {
    id?: string;
    url?: string;
    display_url?: string;
    delete_url?: string;
  };
  error?: { message?: string; code?: number };
  status_code?: number;
};

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function mimeFromBuffer(buf: Buffer): string {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF') return 'image/webp';
  return 'image/jpeg';
}

function parseImgbbResponse(res: Response, json: ImgbbApiResponse): ImgbbUploadResult {
  const msg = json.error?.message || `ImgBB upload failed (HTTP ${res.status})`;
  if (/forbidden to use this website/i.test(msg)) {
    throw new Error(
      'ImgBB blocked uploads from this server (error 103 — common on Render/datacenter IPs). ' +
        'Try a new API key at api.imgbb.com, or use the same key on n8n (often works) and we can store face URLs manually until we add R2 storage. ' +
        'ImgBB may also reject some images after review.',
    );
  }
  if (!res.ok || !json.success || !json.data?.url) {
    throw new Error(msg);
  }
  return {
    url: json.data.url,
    displayUrl: json.data.display_url || json.data.url,
    deleteUrl: json.data.delete_url ?? null,
    id: json.data.id ?? null,
  };
}

async function uploadMultipart(
  key: string,
  imageBytes: Buffer,
  filename: string,
): Promise<ImgbbUploadResult> {
  const form = new FormData();
  const mime = mimeFromBuffer(imageBytes);
  form.append(
    'image',
    new Blob([new Uint8Array(imageBytes)], { type: mime }),
    filename,
  );

  const url = `https://api.imgbb.com/1/upload?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'application/json',
    },
    body: form,
    signal: AbortSignal.timeout(120_000),
  });

  let json: ImgbbApiResponse;
  try {
    json = (await res.json()) as ImgbbApiResponse;
  } catch {
    throw new Error(`ImgBB upload failed (${res.status}) — invalid JSON`);
  }
  return parseImgbbResponse(res, json);
}

async function uploadBase64(
  key: string,
  imageBytes: Buffer,
  name?: string,
): Promise<ImgbbUploadResult> {
  const body = new URLSearchParams();
  body.set('key', key);
  body.set('image', imageBytes.toString('base64'));
  if (name?.trim()) body.set('name', name.trim());

  const res = await fetch('https://api.imgbb.com/1/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': BROWSER_UA,
      Accept: 'application/json',
    },
    body: body.toString(),
    signal: AbortSignal.timeout(120_000),
  });

  let json: ImgbbApiResponse;
  try {
    json = (await res.json()) as ImgbbApiResponse;
  } catch {
    throw new Error(`ImgBB upload failed (${res.status}) — invalid JSON`);
  }
  return parseImgbbResponse(res, json);
}

export async function uploadToImgbb(
  imageBytes: Buffer,
  opts?: { name?: string },
): Promise<ImgbbUploadResult> {
  const key = imgbbApiKey();
  if (!key) {
    throw new Error('IMGBB_API_KEY is not set on the portal (Render env)');
  }
  if (!imageBytes.length) {
    throw new Error('Empty image file');
  }
  if (imageBytes.length > 32 * 1024 * 1024) {
    throw new Error('Image must be under 32 MB (ImgBB limit)');
  }

  const filename = (opts?.name?.trim() || 'upload').replace(/[^\w.-]+/g, '_').slice(0, 80);
  const safeFilename = filename.includes('.') ? filename : `${filename}.jpg`;

  try {
    return await uploadMultipart(key, imageBytes, safeFilename);
  } catch (multipartErr) {
    const msg = multipartErr instanceof Error ? multipartErr.message : String(multipartErr);
    if (/forbidden to use this website/i.test(msg)) {
      throw multipartErr;
    }
    return uploadBase64(key, imageBytes, opts?.name);
  }
}
