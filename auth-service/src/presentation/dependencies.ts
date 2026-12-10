import type { UserRepository } from '../domain/user.ts'
import type { PasswordHasher } from '../application/ports/password-hasher.ts'
import type { TokenService } from '../application/ports/token-service.ts'

export type Dependencies = {
  users: UserRepository
  passwords: PasswordHasher
  tokens: TokenService
  checkDatabase: () => Promise<void>
}

export type AppEnv = {
  Variables: { dependencies: Dependencies; userId: number }
}
