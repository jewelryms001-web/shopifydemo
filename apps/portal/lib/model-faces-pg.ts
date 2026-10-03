import crypto from 'crypto';
import type { ModelFaceAudience } from './model-face-audience';
import { parsePublicImageUrl } from './public-image-url';
import { getPrisma } from './prisma';

export type ModelFaceRow = {
  id: string;
  tenantId: string;
  audience: ModelFaceAudience;
  name: string;
  imgbbUrl: string;
  imgbbDisplayUrl: string;
  imgbbDeleteUrl: string | null;
  refThreeQuarterUrl: string | null;
  refSideUrl: string | null;
  refMaterialUrl: string | null;
  rightsConfirmed: boolean;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

function mapRow(r: {
  id: string;
  tenant_id: string;
  audience: string;
  name: string;
  imgbb_url: string;
  imgbb_display_url: string;
  imgbb_delete_url: string | null;
  ref_three_quarter_url?: string | null;
  ref_side_url?: string | null;
  ref_material_url?: string | null;
  rights_confirmed: boolean;
  is_default: boolean;
  created_at: Date;
  updated_at: Date;
}): ModelFaceRow {
  return {
    id: r.id,
    tenantId: r.tenant_id,
    audience: r.audience as ModelFaceAudience,
    name: r.name,
    imgbbUrl: r.imgbb_url,
    imgbbDisplayUrl: r.imgbb_display_url,
    imgbbDeleteUrl: r.imgbb_delete_url,
    refThreeQuarterUrl: r.ref_three_quarter_url ?? null,
    refSideUrl: r.ref_side_url ?? null,
    refMaterialUrl: r.ref_material_url ?? null,
    rightsConfirmed: r.rights_confirmed,
    isDefault: r.is_default,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

export function modelFacesDbConfigured(): boolean {
  return Boolean(getPrisma());
}

export async function listModelFaces(tenantId = 'default'): Promise<ModelFaceRow[]> {
  const prisma = getPrisma();
  if (!prisma) return [];
  const rows = await prisma.modelFace.findMany({
    where: { tenant_id: tenantId },
    orderBy: [{ audience: 'asc' }, { is_default: 'desc' }, { name: 'asc' }],
  });
  return rows.map(mapRow);
}

export async function getModelFaceById(id: string): Promise<ModelFaceRow | null> {
  const prisma = getPrisma();
  if (!prisma) return null;
  const row = await prisma.modelFace.findUnique({ where: { id } });
  return row ? mapRow(row) : null;
}

export async function resolveModelFaceForRun(opts: {
  tenantId?: string;
  modelFaceId?: string | null;
  audience?: ModelFaceAudience | null;
}): Promise<ModelFaceRow | null> {
  const tenantId = opts.tenantId ?? 'default';
  const prisma = getPrisma();
  if (!prisma) return null;

  const id = String(opts.modelFaceId ?? '').trim();
  if (id) {
    const row = await prisma.modelFace.findFirst({
      where: { id, tenant_id: tenantId },
    });
    return row ? mapRow(row) : null;
  }

  const audience = opts.audience;
  if (!audience) return null;

  const row = await prisma.modelFace.findFirst({
    where: { tenant_id: tenantId, audience, is_default: true },
    orderBy: { updated_at: 'desc' },
  });
  return row ? mapRow(row) : null;
}

async function clearDefaultForAudience(tenantId: string, audience: ModelFaceAudience, exceptId?: string) {
  const prisma = getPrisma();
  if (!prisma) return;
  await prisma.modelFace.updateMany({
    where: {
      tenant_id: tenantId,
      audience,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    data: { is_default: false },
  });
}

export async function createModelFace(input: {
  tenantId?: string;
  audience: ModelFaceAudience;
  name: string;
  imgbbUrl: string;
  imgbbDisplayUrl: string;
  imgbbDeleteUrl?: string | null;
  refThreeQuarterUrl?: string | null;
  refSideUrl?: string | null;
  refMaterialUrl?: string | null;
  rightsConfirmed: boolean;
  isDefault?: boolean;
}): Promise<ModelFaceRow> {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');

  const tenantId = input.tenantId ?? 'default';
  const id = `mf_${crypto.randomBytes(8).toString('hex')}`;
  const isDefault = Boolean(input.isDefault);

  if (isDefault) {
    await clearDefaultForAudience(tenantId, input.audience);
  }

  const row = await prisma.modelFace.create({
    data: {
      id,
      tenant_id: tenantId,
      audience: input.audience,
      name: input.name.trim(),
      imgbb_url: input.imgbbUrl,
      imgbb_display_url: input.imgbbDisplayUrl,
      imgbb_delete_url: input.imgbbDeleteUrl ?? null,
      ref_three_quarter_url: parsePublicImageUrl(input.refThreeQuarterUrl) ?? null,
      ref_side_url: parsePublicImageUrl(input.refSideUrl) ?? null,
      ref_material_url: parsePublicImageUrl(input.refMaterialUrl) ?? null,
      rights_confirmed: input.rightsConfirmed,
      is_default: isDefault,
    },
  });
  return mapRow(row);
}

export async function updateModelFace(
  id: string,
  patch: {
    name?: string;
    rightsConfirmed?: boolean;
    isDefault?: boolean;
    refThreeQuarterUrl?: string | null;
    refSideUrl?: string | null;
    refMaterialUrl?: string | null;
  },
): Promise<ModelFaceRow | null> {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');

  const existing = await prisma.modelFace.findUnique({ where: { id } });
  if (!existing) return null;

  if (patch.isDefault === true) {
    await clearDefaultForAudience(
      existing.tenant_id,
      existing.audience as ModelFaceAudience,
      id,
    );
  }

  const row = await prisma.modelFace.update({
    where: { id },
    data: {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.rightsConfirmed !== undefined
        ? { rights_confirmed: patch.rightsConfirmed }
        : {}),
      ...(patch.isDefault !== undefined ? { is_default: patch.isDefault } : {}),
      ...(patch.refThreeQuarterUrl !== undefined
        ? { ref_three_quarter_url: parsePublicImageUrl(patch.refThreeQuarterUrl) ?? null }
        : {}),
      ...(patch.refSideUrl !== undefined
        ? { ref_side_url: parsePublicImageUrl(patch.refSideUrl) ?? null }
        : {}),
      ...(patch.refMaterialUrl !== undefined
        ? { ref_material_url: parsePublicImageUrl(patch.refMaterialUrl) ?? null }
        : {}),
    },
  });
  return mapRow(row);
}

export async function deleteModelFace(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');
  try {
    await prisma.modelFace.delete({ where: { id } });
    return true;
  } catch {
    return false;
  }
}
