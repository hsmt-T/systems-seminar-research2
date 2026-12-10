import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout } from 'node:timers/promises'
import { Hono } from 'hono'
import { authRoutes } from '../dist/routes/auth.js'
import { createAuthClient } from '../dist/clients/rest/auth/client.js'

function app(fetcher, timeoutMs = 5000) {
    return new Hono().route(
        '/auth',
        authRoutes(
            createAuthClient({
                baseUrl: 'http://auth.test',
                fetcher,
                timeoutMs,
            }),
        ),
    )
}
const json = (body) => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
})

test('register and login forward JSON to the configured auth service', async () => {
    for (const [path, status, body] of [
        ['/auth/register', 201, { user: { id: 7, email: 'a@example.com' } }],
        [
            '/auth/login',
            200,
            { accessToken: 'test-token', tokenType: 'Bearer', expiresIn: 3600 },
        ],
    ]) {
        let request
        const gateway = app(async (input, init) => {
            request = new Request(input, init)
            return Response.json(body, { status })
        })
        const input = { email: 'a@example.com', password: 'a-long-password' }
        const response = await gateway.request(path, json(input))
        assert.equal(response.status, status)
        assert.deepEqual(await response.json(), body)
        assert.equal(response.headers.get('Cache-Control'), 'no-store')
        assert.equal(request.url, `http://auth.test${path}`)
        assert.deepEqual(await request.json(), input)
        assert.equal(request.redirect, 'error')
    }
})

test('me forwards the bearer token without forwarding cookies or identity headers', async () => {
    let request
    const gateway = app(async (input, init) => {
        request = new Request(input, init)
        return Response.json({ user: { id: 7 } })
    })
    const response = await gateway.request('/auth/me', {
        headers: {
            Authorization: 'Bearer test-token',
            'X-User-Id': '99',
            Cookie: 'session=ignored',
        },
    })
    assert.equal(response.status, 200)
    assert.equal(request.method, 'GET')
    assert.equal(request.headers.get('Authorization'), 'Bearer test-token')
    assert.equal(request.headers.get('X-User-Id'), null)
    assert.equal(request.headers.get('Cookie'), null)
})

test('validation, invalid credentials and duplicate registration retain their status', async () => {
    for (const [path, status] of [
        ['/auth/register', 400],
        ['/auth/register', 409],
        ['/auth/login', 401],
        ['/auth/me', 401],
    ]) {
        const gateway = app(async () =>
            Response.json({ error: 'denied' }, { status }),
        )
        const response = await gateway.request(
            path,
            path === '/auth/me' ? {} : json({}),
        )
        assert.equal(response.status, status)
        assert.deepEqual(await response.json(), { error: 'denied' })
        assert.equal(response.headers.get('Cache-Control'), 'no-store')
    }
})

test('connection errors, server failures, redirects, malformed JSON and timeouts become 503', async () => {
    for (const fetcher of [
        async () => {
            throw new Error('Connection refused')
        },
        async () => new Response('private service error', { status: 500 }),
        async () =>
            new Response(null, {
                status: 302,
                headers: { Location: 'https://elsewhere.test' },
            }),
        async () => new Response('<html>invalid</html>'),
        async (_input, init) => {
            await setTimeout(100, undefined, { signal: init.signal })
            return Response.json({})
        },
    ]) {
        const response = await app(fetcher, 20).request('/auth/login', json({}))
        assert.equal(response.status, 503)
        assert.deepEqual(await response.json(), {
            error: 'Authentication service unavailable',
        })
        assert.equal(response.headers.get('Cache-Control'), 'no-store')
    }
})

test('oversized requests are rejected before contacting auth-service', async () => {
    let calls = 0
    const gateway = app(async () => {
        calls++
        return Response.json({})
    })
    const response = await gateway.request(
        '/auth/register',
        json({ password: 'a'.repeat(17 * 1024) }),
    )
    assert.equal(response.status, 413)
    assert.equal(calls, 0)
})
