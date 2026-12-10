import { serve } from '@hono/node-server'
import { Pool } from 'pg'
import { createApp } from './presentation/app.ts'
import { userRepository } from './infrastructure/persistence/user-repository.ts'
import { passwordHasher } from './infrastructure/security/password-hasher.ts'
import { tokenService } from './infrastructure/security/token-service.ts'

const connectionString = process.env.DATABASE_URL
const secret = process.env.JWT_SECRET
const port = Number(process.env.PORT ?? 3001)
if (!connectionString) throw new Error('DATABASE_URL is required')
if (!secret || secret.length < 32)
  throw new Error('JWT_SECRET must have at least 32 characters')
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('Invalid PORT')

const pool = new Pool({
  connectionString,
  max: 5,
  connectionTimeoutMillis: 5000,
  query_timeout: 5000,
})
pool.on('error', (error) =>
  console.error('Auth database connection failed', error),
)
const app = createApp({
  users: userRepository(pool),
  passwords: passwordHasher,
  tokens: tokenService(secret),
  checkDatabase: async () => {
    await pool.query('SELECT 1')
  },
})
const server = serve({ fetch: app.fetch, port })
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => {
      void pool.end()
    })
  })
}
