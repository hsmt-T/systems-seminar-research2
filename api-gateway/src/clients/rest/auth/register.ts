import { client } from './client.js'
import { requestAuth } from './request.js'
import type { AuthClient } from './type.js'

export function registerUser(
    request: Request,
    authClient: AuthClient = client,
): Promise<Response> {
    return requestAuth(authClient, '/auth/register', 'POST', request)
}
