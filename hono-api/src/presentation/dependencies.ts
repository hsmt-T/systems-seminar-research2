import type { AuthService } from '../application/ports/auth-service.ts'
import type { ProductRepository } from '../domain/product.ts'
import type { OrderRepository } from '../domain/order.ts'
import type { FavoriteRepository } from '../domain/favorite.ts'

export type Dependencies = {
  products: ProductRepository
  orders: OrderRepository
  favorites: FavoriteRepository
  auth: AuthService
  checkDatabase: () => Promise<void>
}
export type AppEnv = {
  Bindings: CloudflareBindings
  Variables: { dependencies: Dependencies; userId: number }
}
