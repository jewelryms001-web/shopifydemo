import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export function postgresConfigured() {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/** Singleton Prisma client (Render / serverless-safe). */
export function getPrisma(): PrismaClient | null {
  if (!postgresConfigured()) return null;
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = new PrismaClient({
      log: process.env.PRISMA_LOG === '1' ? ['error', 'warn'] : ['error'],
    });
  }
  return globalForPrisma.prisma;
}
