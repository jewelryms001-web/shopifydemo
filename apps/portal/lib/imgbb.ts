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
  error?: { message?: string };
};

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

  const body = new URLSearchParams();
  body.set('key', key);
  body.set('image', imageBytes.toString('base64'));
  if (opts?.name?.trim()) body.set('name', opts.name.trim());

  const res = await fetch('https://api.imgbb.com/1/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  let json: ImgbbApiResponse;
  try {
    json = (await res.json()) as ImgbbApiResponse;
  } catch {
    throw new Error(`ImgBB upload failed (${res.status}) — invalid JSON`);
  }

  if (!res.ok || !json.success || !json.data?.url) {
    const msg = json.error?.message || `ImgBB upload failed (${res.status})`;
    throw new Error(msg);
  }

  return {
    url: json.data.url,
    displayUrl: json.data.display_url || json.data.url,
    deleteUrl: json.data.delete_url ?? null,
    id: json.data.id ?? null,
  };
}
