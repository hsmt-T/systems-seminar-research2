import { Pool } from 'pg'
import type { User } from '../src/domain/user.ts'

const sourceUrl = process.env.LEGACY_DATABASE_URL
const targetUrl = process.env.DATABASE_URL
if (!sourceUrl || !targetUrl)
  throw new Error('LEGACY_DATABASE_URL and DATABASE_URL are required')
const source = new Pool({ connectionString: sourceUrl, max: 1 })
const target = new Pool({ connectionString: targetUrl, max: 1 })
try {
  const from = new URL(sourceUrl)
  const to = new URL(targetUrl)
  if (
    from.hostname === to.hostname &&
    (from.port || '5432') === (to.port || '5432') &&
    from.pathname === to.pathname
  )
    throw new Error('Source and target must be different databases')
  const identity =
    'SELECT current_database() AS name, pg_postmaster_start_time() AS started'
  const [sourceIdentity, targetIdentity] = await Promise.all([
    source.query(identity),
    target.query(identity),
  ])
  if (
    JSON.stringify(sourceIdentity.rows[0]) ===
    JSON.stringify(targetIdentity.rows[0])
  )
    throw new Error('Source and target refer to the same database')
  await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  await target.query('BEGIN')
  await target.query('LOCK TABLE "User" IN ACCESS EXCLUSIVE MODE')
  const existing = await target.query<{ count: string }>(
    'SELECT count(*) FROM "User"',
  )
  if (existing.rows[0].count !== '0')
    throw new Error('Target User table must be empty; no records were changed')
  const users = await source.query<User>(
    'SELECT "id", "email", "name", "pass", "createdAt" FROM "User" ORDER BY "id"',
  )
  const sequence = await source.query<{
    last_value: string
    is_called: boolean
  }>('SELECT last_value, is_called FROM "User_id_seq"')
  for (const user of users.rows) {
    await target.query(
      'INSERT INTO "User" ("id", "email", "name", "pass", "createdAt") VALUES ($1, $2, $3, $4, $5)',
      [user.id, user.email, user.name, user.pass, user.createdAt],
    )
  }
  await target.query(
    `SELECT setval(pg_get_serial_sequence('"User"', 'id'), $1, $2)`,
    [sequence.rows[0].last_value, sequence.rows[0].is_called],
  )
  await target.query('COMMIT')
  await source.query('COMMIT')
  console.log(
    `Imported ${users.rowCount} users; IDs and password hashes preserved`,
  )
} catch (error) {
  await Promise.allSettled([source.query('ROLLBACK'), target.query('ROLLBACK')])
  throw error
} finally {
  await Promise.all([source.end(), target.end()])
}
