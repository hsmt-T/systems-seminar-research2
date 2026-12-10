import type { Pool } from 'pg'
import type { User, UserRepository } from '../../domain/user.ts'
import { DomainError } from '../../domain/errors.ts'

export function userRepository(pool: Pool): UserRepository {
  return {
    async findById(id) {
      const result = await pool.query<User>(
        'SELECT "id", "email", "name", "pass", "createdAt" FROM "User" WHERE "id" = $1',
        [id],
      )
      return result.rows[0] ?? null
    },
    async findByEmail(email) {
      const result = await pool.query<User>(
        'SELECT "id", "email", "name", "pass", "createdAt" FROM "User" WHERE "email" = $1',
        [email],
      )
      return result.rows[0] ?? null
    },
    async create(input) {
      try {
        const result = await pool.query<User>(
          'INSERT INTO "User" ("email", "name", "pass") VALUES ($1, $2, $3) RETURNING "id", "email", "name", "pass", "createdAt"',
          [input.email, input.name, input.pass],
        )
        return result.rows[0]
      } catch (error) {
        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === '23505'
        )
          throw new DomainError('CONFLICT', 'Email is already registered')
        throw error
      }
    },
  }
}
