import { client } from './client.js'
import { requestAuth } from './request.js'
import type { AuthClient } from './type.js'

export function loginUser(
    request: Request,
    authClient: AuthClient = client,
): Promise<Response> {
    return requestAuth(authClient, '/auth/login', 'POST', request)
}
