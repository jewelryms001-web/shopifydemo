import { getPrisma } from './prisma';
import { hashPassword, verifyPassword } from './qa-auth';

export type QaUserPublic = {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
};

function mapPublic(row: {
  id: string;
  email: string;
  display_name: string;
  created_at: Date;
}): QaUserPublic {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: row.created_at.toISOString(),
  };
}

export async function createQaUser(
  email: string,
  displayName: string,
  password: string,
): Promise<QaUserPublic> {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');
  const normalized = email.trim().toLowerCase();
  const name = displayName.trim();
  if (!normalized.includes('@')) throw new Error('Valid email required');
  if (name.length < 2) throw new Error('Display name is too short');
  if (password.length < 8) throw new Error('Password must be at least 8 characters');

  const existing = await prisma.qaUser.findUnique({ where: { email: normalized } });
  if (existing) throw new Error('Email already registered');

  const id = crypto.randomUUID();
  const password_hash = await hashPassword(password);
  const row = await prisma.qaUser.create({
    data: {
      id,
      email: normalized,
      display_name: name,
      password_hash,
    },
  });
  return mapPublic(row);
}

export async function authenticateQaUser(
  email: string,
  password: string,
): Promise<QaUserPublic | null> {
  const prisma = getPrisma();
  if (!prisma) return null;
  const normalized = email.trim().toLowerCase();
  const row = await prisma.qaUser.findUnique({ where: { email: normalized } });
  if (!row) return null;
  const ok = await verifyPassword(password, row.password_hash);
  if (!ok) return null;
  return mapPublic(row);
}

export async function getQaUserById(id: string): Promise<QaUserPublic | null> {
  const prisma = getPrisma();
  if (!prisma) return null;
  const row = await prisma.qaUser.findUnique({ where: { id } });
  return row ? mapPublic(row) : null;
}

export async function listQaUsers(limit = 100): Promise<QaUserPublic[]> {
  const prisma = getPrisma();
  if (!prisma) return [];
  const rows = await prisma.qaUser.findMany({
    take: Math.min(limit, 200),
    orderBy: { display_name: 'asc' },
  });
  return rows.map(mapPublic);
}
