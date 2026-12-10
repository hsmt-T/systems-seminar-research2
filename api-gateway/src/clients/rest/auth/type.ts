export type AuthClient = {
    baseUrl: URL
    fetcher: typeof fetch
    timeoutMs: number
}
