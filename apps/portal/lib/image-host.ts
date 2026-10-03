/** Where generated AI view PNGs are hosted (Cloudinary preferred on Render — ImgBB often blocks datacenter IPs). */

import { cloudinaryConfigured, uploadToCloudinary } from './cloudinary-storage';
import { imgbbConfigured, uploadToImgbb } from './imgbb';

export type ImageHostBackend = 'cloudinary' | 'imgbb';

export function imageHostBackend(): ImageHostBackend {
  const raw = process.env.PORTAL_IMAGE_STORAGE?.trim().toLowerCase();
  if (raw === 'imgbb') return 'imgbb';
  if (raw === 'cloudinary' || raw === 'cloudinary.com') return 'cloudinary';
  if (cloudinaryConfigured()) return 'cloudinary';
  return 'imgbb';
}

export function imageHostConfigured(): boolean {
  if (imageHostBackend() === 'cloudinary') return cloudinaryConfigured();
  return imgbbConfigured();
}

export function imageHostLabel(): string {
  return imageHostBackend() === 'cloudinary' ? 'Cloudinary' : 'ImgBB';
}

/** Upload generated or mock view bytes; returns public HTTPS URL. */
export async function uploadHostedImage(
  bytes: Buffer,
  label: string,
): Promise<string> {
  const safe = label.replace(/[^\w.-]+/g, '_').slice(0, 96);
  if (imageHostBackend() === 'cloudinary') {
    const out = await uploadToCloudinary(bytes, { name: safe });
    return out.url;
  }
  if (!imgbbConfigured()) {
    throw new Error(
      'IMGBB_API_KEY not set — use Cloudinary on Render (CLOUDINARY_URL) or set IMGBB_API_KEY',
    );
  }
  const uploaded = await uploadToImgbb(bytes, { name: safe });
  return uploaded.url;
}
