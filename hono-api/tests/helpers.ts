import { fixture as authFixture } from '../../auth-service/tests/helpers.ts'
import { authService } from '../src/infrastructure/clients/auth-service.ts'
import { createApp } from '../src/presentation/app.ts'
import type { Dependencies } from '../src/presentation/dependencies.ts'

export function fixture(overrides: Partial<Dependencies> = {}) {
  const auth = authFixture()
  const records = auth.records
  const dependencies: Dependencies = {
    products: {
      list: async () => [],
      find: async () => null,
      create: async () => {
        throw new Error('Not configured')
      },
      update: async () => {
        throw new Error('Not configured')
      },
      remove: async () => {
        throw new Error('Not configured')
      },
    },
    orders: {
      list: async () => [],
      find: async () => null,
      create: async () => {
        throw new Error('Not configured')
      },
      replace: async () => {
        throw new Error('Not configured')
      },
      cancel: async () => {
        throw new Error('Not configured')
      },
    },
    favorites: {
      list: async () => [],
      add: async () => {},
      remove: async () => {},
    },
    auth: authService('http://auth.test', (input, init) =>
      auth.app.request(new Request(input, init)),
    ),
    checkDatabase: async () => {},
    ...overrides,
  }
  return { app: createApp(() => dependencies), records, dependencies }
}
export const json = (body: unknown) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
