import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { fixture, json } from './helpers.ts'
import { tokenService } from '../src/infrastructure/security/token-service.ts'
import { sign } from 'hono/jwt'

test('login issues a bearer token and omits password data', async () => {
  const { app } = fixture()
  await app.request(
    '/auth/register',
    json({ email: 'alice@example.com', password: 'a-long-password' }),
  )
  const result = await app.request(
    '/auth/login',
    json({ email: 'ALICE@example.com', password: 'a-long-password' }),
  )
  assert.equal(result.status, 200)
  assert.equal(result.headers.get('Cache-Control'), 'no-store')
  const body = await result.json()
  assert.equal(body.accessToken, 'test-token:1')
  assert.equal('pass' in body.user, false)
  for (const email of ['alice@example.com', 'nobody@example.com']) {
    const response = await app.request(
      '/auth/login',
      json({ email, password: 'wrong-password' }),
    )
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), {
      error: 'Invalid email or password',
    })
  }
})
test('JWT validates signature, expiry, algorithm and required claims', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  })
  const tokens = tokenService(privateKey, publicKey)
  const issued = await tokens.issue(42)
  assert.equal(await tokens.verify(issued.accessToken), 42)
  await assert.rejects(tokens.verify(issued.accessToken + 'bad'))
  const iat = Math.floor(Date.now() / 1000)
  const valid = {
    sub: '42',
    iat,
    exp: iat + 60,
    iss: 'hono-ec-api',
    aud: 'ec-api',
  }
  for (const claims of [
    { ...valid, exp: undefined },
    { ...valid, iat: 0, exp: 1 },
    { ...valid, iss: 'wrong' },
    { ...valid, aud: 'wrong' },
  ]) {
    await assert.rejects(tokens.verify(await sign(claims, privateKey, 'RS256')))
  }
  await assert.rejects(
    tokens.verify(await sign(valid, 'old-test-secret-only', 'HS256')),
  )
})
