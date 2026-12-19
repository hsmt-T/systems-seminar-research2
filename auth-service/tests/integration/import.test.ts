import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'
import { userRepository } from '../../src/infrastructure/persistence/user-repository.ts'
import { passwordHasher } from '../../src/infrastructure/security/password-hasher.ts'
import { tokenService } from '../../src/infrastructure/security/token-service.ts'
import { createApp } from '../../src/presentation/app.ts'

const execute = promisify(execFile)
await test('separate databases preserve legacy IDs, passwords, tokens and sequence state', async () => {
  const sourceUrl = new URL(process.env.DATABASE_URL ?? '')
  const targetUrl = new URL(process.env.AUTH_DATABASE_URL ?? '')
  assert.equal(sourceUrl.pathname, '/ec_api_test')
  assert.equal(targetUrl.pathname, '/auth_api_test')
  const schema = `auth_migration_${randomBytes(8).toString('hex')}`
  sourceUrl.searchParams.set('options', `-csearch_path=${schema}`)
  targetUrl.searchParams.set('options', `-csearch_path=${schema}`)
  const source = new Pool({ connectionString: sourceUrl.href })
  const target = new Pool({ connectionString: targetUrl.href })
  try {
    for (const pool of [source, target]) {
      await pool.query(`CREATE SCHEMA "${schema}"`)
      await pool.query(
        await readFile(
          new URL('../../db/init/001_users.sql', import.meta.url),
          'utf8',
        ),
      )
    }
    const pass = await passwordHasher.hash('legacy-account-password')
    await source.query(
      'INSERT INTO "User" ("id", "email", "name", "pass", "createdAt") VALUES (42, $1, $2, $3, $4)',
      ['legacy@example.com', 'Legacy', pass, new Date('2026-01-01T00:00:00Z')],
    )
    await source.query(`SELECT setval('"User_id_seq"', 100, true)`)
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    })
    const tokens = tokenService(privateKey, publicKey)
    const oldToken = (await tokens.issue(42)).accessToken
    const options = {
      cwd: fileURLToPath(new URL('../../', import.meta.url)),
      env: {
        ...process.env,
        LEGACY_DATABASE_URL: sourceUrl.href,
        DATABASE_URL: targetUrl.href,
      },
    }
    const imported = await execute(
      process.execPath,
      ['scripts/import-users.ts'],
      options,
    )
    assert.match(imported.stdout, /Imported 1 users/)
    const users = userRepository(target)
    const user = await users.findById(42)
    assert.equal(user?.pass, pass)
    assert.equal(user?.createdAt.toISOString(), '2026-01-01T00:00:00.000Z')
    assert.equal((await source.query('SELECT "id" FROM "User"')).rowCount, 1)
    const app = createApp({
      users,
      passwords: passwordHasher,
      tokens,
      checkDatabase: async () => {
        await target.query('SELECT 1')
      },
    })
    const login = await app.request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'legacy@example.com',
        password: 'legacy-account-password',
      }),
    })
    assert.equal(login.status, 200)
    assert.equal(
      (
        await app.request('/auth/me', {
          headers: { Authorization: `Bearer ${oldToken}` },
        })
      ).status,
      200,
    )
    assert.equal(
      (await users.create({ email: 'next@example.com', name: null, pass })).id,
      101,
    )
    await assert.rejects(
      execute(process.execPath, ['scripts/import-users.ts'], options),
      /Target User table must be empty/,
    )
    assert.equal((await target.query('SELECT "id" FROM "User"')).rowCount, 2)
  } finally {
    for (const pool of [source, target]) {
      await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
      await pool.end()
    }
  }
})
