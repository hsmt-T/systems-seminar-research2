import { sign, verify } from 'hono/jwt'
import type { TokenService } from '../../application/ports/token-service.ts'
import { DomainError } from '../../domain/errors.ts'

const issuer = 'hono-ec-api'
const audience = 'ec-api'

export function tokenService(
  privateKey: string,
  publicKey: string,
): TokenService {
  return {
    async issue(userId) {
      const iat = Math.floor(Date.now() / 1000)
      return {
        accessToken: await sign(
          {
            sub: String(userId),
            iat,
            exp: iat + 3600,
            iss: issuer,
            aud: audience,
          },
          privateKey,
          'RS256',
        ),
        expiresIn: 3600,
      }
    },
    async verify(token) {
      try {
        const payload = await verify(token, publicKey, 'RS256')
        const id =
          typeof payload.sub === 'string' && /^[1-9]\d*$/.test(payload.sub)
            ? Number(payload.sub)
            : NaN
        if (
          !Number.isSafeInteger(id) ||
          payload.iss !== issuer ||
          payload.aud !== audience ||
          typeof payload.exp !== 'number' ||
          typeof payload.iat !== 'number'
        )
          throw new Error('Invalid claims')
        return id
      } catch {
        throw new DomainError('UNAUTHENTICATED', 'Invalid or expired token')
      }
    },
  }
}
