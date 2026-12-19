import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { generateKeyPairSync } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { setTimeout } from 'node:timers/promises'
import process from 'node:process'
import { URL } from 'node:url'
import { parse } from 'dotenv'

const connection = process.env.DATABASE_URL ?? ''
const settings = parse(readFileSync('.dev.vars', 'utf8'))
const authConnection = process.env.AUTH_DATABASE_URL ?? ''
if (
  new URL(authConnection).pathname !== '/auth_api_test' ||
  authConnection === connection
)
  throw new Error(
    'Set AUTH_DATABASE_URL to the separate auth_api_test database',
  )
// Guard before migration, not just before test data is written.
if (
  new URL(connection).pathname !== '/ec_api_test' ||
  settings.DATABASE_URL !== connection
)
  throw new Error(
    'Set DATABASE_URL and .dev.vars to the same dedicated ec_api_test database',
  )

const authInit = spawnSync(
  process.execPath,
  ['../auth-service/scripts/init-db.ts'],
  {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: authConnection },
  },
)
if (authInit.error) throw authInit.error
if (authInit.status !== 0) process.exit(authInit.status ?? 1)

const commands = [
  ['pnpm', ['db:generate']],
  ['pnpm', ['db:deploy']],
  ['pnpm', ['test:db']],
  [
    process.execPath,
    ['--test', '../auth-service/tests/integration/import.test.ts'],
  ],
]
for (const [command, args] of commands) {
  const result = spawnSync(command, args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

// The auth service owns authentication; Workers integration tests call it over REST.
const authUrl = new URL(settings.AUTH_SERVICE_URL ?? 'http://127.0.0.1:3001')
if (authUrl.hostname !== '127.0.0.1' || authUrl.protocol !== 'http:')
  throw new Error('Integration tests require a local AUTH_SERVICE_URL')
const keyDirectory = mkdtempSync(join(tmpdir(), 'ec-auth-test-'))
let auth
try {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  })
  const privateKeyPath = join(keyDirectory, 'private.pem')
  const publicKeyPath = join(keyDirectory, 'public.pem')
  writeFileSync(privateKeyPath, privateKey, { mode: 0o600 })
  writeFileSync(publicKeyPath, publicKey)
  auth = spawn(process.execPath, ['../auth-service/src/index.ts'], {
    env: {
      ...process.env,
      DATABASE_URL: authConnection,
      JWT_PRIVATE_KEY_PATH: privateKeyPath,
      JWT_PUBLIC_KEY_PATH: publicKeyPath,
      PORT: authUrl.port || '80',
    },
    stdio: 'inherit',
  })
  let ready = false
  for (let attempt = 0; attempt < 50; attempt++) {
    if (auth.exitCode !== null)
      throw new Error('Auth service exited before readiness')
    try {
      const response = await globalThis.fetch(new URL('/health/db', authUrl), {
        signal: globalThis.AbortSignal.timeout(1000),
      })
      if (response.ok) {
        ready = true
        break
      }
    } catch {
      /* Wait for the local server to listen. */
    }
    await setTimeout(100)
  }
  if (!ready) throw new Error('Auth service failed its readiness check')
  for (const name of ['register', 'login', 'me', 'commerce']) {
    const result = spawnSync(
      process.execPath,
      ['scripts/check-api.mjs', `tests/integration/${name}.jsonl`],
      { stdio: 'inherit' },
    )
    if (result.error) throw result.error
    if (result.status !== 0)
      throw new Error(`Integration check failed: ${name}`)
  }
} finally {
  auth?.kill('SIGTERM')
  rmSync(keyDirectory, { recursive: true, force: true })
}
