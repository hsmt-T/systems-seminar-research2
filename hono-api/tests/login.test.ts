import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture, json } from './helpers.ts'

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
