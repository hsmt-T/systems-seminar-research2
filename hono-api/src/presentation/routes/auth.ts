import { Hono } from 'hono'
import type { AppEnv } from '../dependencies.ts'

export function authRoutes() {
  return new Hono<AppEnv>()
    .post('/register', (c) => c.var.dependencies.auth.request(c.req.raw))
    .post('/login', (c) => c.var.dependencies.auth.request(c.req.raw))
    .get('/me', (c) => c.var.dependencies.auth.request(c.req.raw))
}
