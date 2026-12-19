import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import { client } from '../clients/rest/auth/client.js'
import { registerUser } from '../clients/rest/auth/register.js'
import { loginUser } from '../clients/rest/auth/login.js'
import { getCurrentUser } from '../clients/rest/auth/current-user.js'
import type { AuthClient } from '../clients/rest/auth/type.js'

export function authRoutes(authClient: AuthClient = client) {
    const auth = new Hono()
    auth.use(async (c, next) => {
        c.header('Cache-Control', 'no-store')
        await next()
    })
    auth.use(bodyLimit({ maxSize: 16 * 1024 }))
    auth.onError((error, c) => {
        if (error instanceof HTTPException) return c.json({ error: error.message }, error.status)
        console.error('Auth request failed', error)
        return c.json({ error: 'Internal server error' }, 500)
    })
    auth.post('/register', (c) => registerUser(c.req.raw, authClient))
    auth.post('/login', (c) => loginUser(c.req.raw, authClient))
    auth.get('/me', (c) => getCurrentUser(c.req.raw, authClient))

    return auth
}

export default authRoutes()
