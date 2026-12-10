import { HTTPException } from 'hono/http-exception'
import type { AuthClient } from './type.js'

export async function requestAuth(
    client: AuthClient,
    path: '/auth/register' | '/auth/login' | '/auth/me',
    method: 'POST' | 'GET',
    request: Request,
): Promise<Response> {
    const headers = new Headers()
    for (const name of ['Authorization', 'Content-Type']) {
        const value = request.headers.get(name)
        if (value) headers.set(name, value)
    }

    try {
        const response = await client.fetcher(new URL(path, client.baseUrl), {
            method,
            headers,
            body: method === 'GET' ? undefined : await request.arrayBuffer(),
            redirect: 'error',
            signal: AbortSignal.timeout(client.timeoutMs),
        })
        if (![200, 201, 400, 401, 409, 413, 429].includes(response.status)) {
            throw new Error('Unexpected auth service response')
        }
        const body: unknown = await response.json()
        return Response.json(body, {
            status: response.status,
            headers: { 'Cache-Control': 'no-store' },
        })
    } catch {
        throw new HTTPException(503, {
            message: 'Authentication service unavailable',
        })
    }
}
