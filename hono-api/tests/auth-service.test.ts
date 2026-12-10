import { test } from 'node:test'
import assert from 'node:assert/strict'
import { authService } from '../src/infrastructure/clients/auth-service.ts'
import { fixture, json } from './helpers.ts'

test('auth transport forwards only credentials and JSON to the configured origin', async () => {
  let received: Request | undefined
  const auth = authService('http://auth.test', async (input, init) => {
    received = new Request(input, init)
    return Response.json({ user: { id: 7 } })
  })
  const response = await auth.request(
    new Request('http://api.test/auth/login', {
      ...json({ email: 'a@example.com', password: 'a-long-password' }),
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test',
        'X-User-Id': '99',
        Cookie: 'ignored=true',
      },
    }),
  )
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(received?.url, 'http://auth.test/auth/login')
  assert.equal(received.headers.get('Authorization'), 'Bearer test')
  assert.equal(received.headers.get('X-User-Id'), null)
  assert.equal(received.headers.get('Cookie'), null)
  assert.equal(received.redirect, 'manual')
  assert.equal((await received.json()).email, 'a@example.com')
})

test('auth redirects are rejected for public auth routes and protected operations', async () => {
  for (const status of [301, 302, 303, 307, 308]) {
    let calls = 0
    const { app } = fixture({
      auth: authService('http://auth.test', async (_input, init) => {
        calls++
        assert.equal(init?.redirect, 'manual')
        return new Response(null, {
          status,
          headers: { Location: 'https://unexpected.test' },
        })
      }),
    })
    assert.equal((await app.request('/auth/login', json({}))).status, 503)
    assert.equal(
      (
        await app.request('/orders', {
          headers: { Authorization: 'Bearer token' },
        })
      ).status,
      503,
    )
    assert.equal(calls, 2)
  }
})

test('auth outage returns 503 and never executes protected mutations', async () => {
  for (const fetcher of [
    async () => {
      throw new Error('Connection refused')
    },
    async () =>
      Response.json({ error: 'Database unavailable' }, { status: 500 }),
  ]) {
    const { app, dependencies } = fixture({
      auth: authService('http://auth.test', fetcher),
    })
    let writes = 0
    dependencies.products.create = async () => {
      writes++
      throw new Error('Must not run')
    }
    const response = await app.request('/products', {
      ...json({ sku: 'A', name: 'A', price: 1, stock: 1 }),
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer anything',
      },
    })
    assert.equal(response.status, 503)
    assert.equal(writes, 0)
    assert.equal((await app.request('/auth/login', json({}))).status, 503)
  }
})

test('invalid auth responses fail closed; an invalid token stays 401', async () => {
  for (const response of [
    new Response('invalid JSON'),
    Response.json({ user: { id: '1' } }),
    Response.json({ user: { id: 0 } }),
    Response.json({ user: { id: 2147483648 } }),
    Response.json({ user: { id: 1 } }, { status: 302 }),
    Response.json({ error: 'denied' }, { status: 403 }),
  ]) {
    const { app } = fixture({
      auth: authService('http://auth.test', async () => response),
    })
    assert.equal(
      (
        await app.request('/orders', {
          headers: { Authorization: 'Bearer token' },
        })
      ).status,
      503,
    )
  }
  const { app } = fixture({
    auth: authService('http://auth.test', async () =>
      Response.json({ error: 'invalid token' }, { status: 401 }),
    ),
  })
  assert.equal(
    (
      await app.request('/orders', {
        headers: { Authorization: 'Bearer invalid', 'X-User-Id': '1' },
      })
    ).status,
    401,
  )
})
