import type { AuthClient } from './type.js'

export function createAuthClient({
    baseUrl = process.env.AUTH_SERVICE_URL ?? 'http://127.0.0.1:3001',
    fetcher = fetch,
    timeoutMs = 5_000,
}: {
    baseUrl?: string
    fetcher?: typeof fetch
    timeoutMs?: number
} = {}): AuthClient {
    const base = new URL(baseUrl)
    if (
        !['http:', 'https:'].includes(base.protocol) ||
        base.username ||
        base.password
    ) {
        throw new Error(
            'AUTH_SERVICE_URL must be an HTTP(S) URL without credentials',
        )
    }

    return { baseUrl: base, fetcher, timeoutMs }
}

export const client = createAuthClient()
