import { serve } from '@hono/node-server'
import { Pool } from 'pg'
import { readFileSync } from 'node:fs'
import { createPrivateKey, createPublicKey } from 'node:crypto'
import { createApp } from './presentation/app.ts'
import { userRepository } from './infrastructure/persistence/user-repository.ts'
import { passwordHasher } from './infrastructure/security/password-hasher.ts'
import { tokenService } from './infrastructure/security/token-service.ts'

const connectionString = process.env.DATABASE_URL
const privateKeyPath = process.env.JWT_PRIVATE_KEY_PATH
const publicKeyPath = process.env.JWT_PUBLIC_KEY_PATH
const port = Number(process.env.PORT ?? 3001)
if (!connectionString) throw new Error('DATABASE_URL is required')
if (!privateKeyPath || !publicKeyPath)
  throw new Error('JWT_PRIVATE_KEY_PATH and JWT_PUBLIC_KEY_PATH are required')
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('Invalid PORT')

const privateKey = createPrivateKey(readFileSync(privateKeyPath))
const publicKey = createPublicKey(readFileSync(publicKeyPath))
if (
  privateKey.asymmetricKeyType !== 'rsa' ||
  !createPublicKey(privateKey).equals(publicKey)
)
  throw new Error('JWT keys must be a matching RSA key pair')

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
  tokens: tokenService(
    privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  ),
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
