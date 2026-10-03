import type { ModelFaceRow } from './model-faces-pg';
import { parsePublicImageUrl } from './public-image-url';

/** Front = primary upload; optional ¾, side, material reference URLs. */
export function modelFaceReferenceUrls(face: ModelFaceRow): string[] {
  const urls: string[] = [];
  const add = (u: string | null | undefined) => {
    const p = parsePublicImageUrl(u);
    if (p && !urls.includes(p)) urls.push(p);
  };
  add(face.imgbbDisplayUrl || face.imgbbUrl);
  add(face.refThreeQuarterUrl);
  add(face.refSideUrl);
  add(face.refMaterialUrl);
  return urls;
}
