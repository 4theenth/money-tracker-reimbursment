import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

const isDev = process.env.NODE_ENV !== 'production'

if (isDev) {
  console.log('[lib/prisma.ts] Initializing Prisma Client...')
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: isDev ? ['query', 'error', 'warn'] : ['error', 'warn'],
  })

if (isDev) {
  console.log('[lib/prisma.ts] Prisma Client initialized:', !!prisma)
  globalForPrisma.prisma = prisma
}
