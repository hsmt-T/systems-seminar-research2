import { authService } from './infrastructure/clients/auth-service.ts'
import { productRepository } from './infrastructure/persistence/product-repository.ts'
import { orderRepository } from './infrastructure/persistence/order-repository.ts'
import { favoriteRepository } from './infrastructure/persistence/favorite-repository.ts'
import { Hono } from 'hono'
import { createPrismaClient } from './lib/prisma.ts'
import { createApp } from './presentation/app.ts'

// Composition root: only the outer layer knows about both Prisma and Hono.
const app = new Hono<{ Bindings: CloudflareBindings }>()
app.all('*', async (c) => {
  const prisma = createPrismaClient(c.env.DATABASE_URL)
  const api = createApp(() => ({
    auth: authService(c.env.AUTH_SERVICE_URL),
    products: productRepository(prisma),
    orders: orderRepository(prisma),
    favorites: favoriteRepository(prisma),
    checkDatabase: async () => {
      await prisma.$queryRaw`SELECT 1`
    },
  }))
  try {
    return await api.fetch(c.req.raw, c.env, c.executionCtx)
  } finally {
    c.executionCtx.waitUntil(prisma.$disconnect())
  }
})
export default app
