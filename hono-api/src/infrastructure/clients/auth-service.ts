import { HTTPException } from 'hono/http-exception'
import type { AuthService } from '../../application/ports/auth-service.ts'
import { DomainError } from '../../domain/errors.ts'

export function authService(
  baseUrl: string,
  fetcher: typeof fetch = fetch,
): AuthService {
  const base = new URL(baseUrl)
  if (
    !['http:', 'https:'].includes(base.protocol) ||
    base.username ||
    base.password
  )
    throw new Error(
      'AUTH_SERVICE_URL must be an HTTP(S) URL without credentials',
    )

  async function request(input: Request): Promise<Response> {
    const path = new URL(input.url).pathname
    if (!['/auth/register', '/auth/login', '/auth/me'].includes(path))
      throw new Error('Unsupported auth endpoint')
    const headers = new Headers()
    for (const name of ['Authorization', 'Content-Type']) {
      const value = input.headers.get(name)
      if (value) headers.set(name, value)
    }
    try {
      const response = await fetcher(new URL(path, base), {
        method: input.method,
        headers,
        body: input.method === 'GET' ? undefined : await input.arrayBuffer(),
        signal: AbortSignal.timeout(5000),
        redirect: 'manual',
      })
      if (
        (response.status >= 300 && response.status < 400) ||
        response.status >= 500
      )
        throw new Error('Auth service unavailable')
      return new Response(await response.arrayBuffer(), {
        status: response.status,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
      })
    } catch {
      throw new HTTPException(503, {
        message: 'Authentication service unavailable',
      })
    }
  }

  return {
    request,
    async authenticate(authorization) {
      const response = await request(
        new Request(new URL('/auth/me', base), {
          headers: { Authorization: authorization },
        }),
      )
      if (response.status === 401)
        throw new DomainError('UNAUTHENTICATED', 'Invalid or expired token')
      if (response.status !== 200)
        throw new HTTPException(503, {
          message: 'Authentication service unavailable',
        })
      let body: unknown
      try {
        body = await response.json()
      } catch {
        throw new HTTPException(503, {
          message: 'Invalid authentication service response',
        })
      }
      if (
        typeof body !== 'object' ||
        body === null ||
        !('user' in body) ||
        typeof body.user !== 'object' ||
        body.user === null ||
        !('id' in body.user) ||
        typeof body.user.id !== 'number' ||
        !Number.isInteger(body.user.id) ||
        body.user.id < 1 ||
        body.user.id > 2147483647
      )
        throw new HTTPException(503, {
          message: 'Invalid authentication service response',
        })
      return body.user.id
    },
  }
}
