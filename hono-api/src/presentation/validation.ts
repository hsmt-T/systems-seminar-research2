import { HTTPException } from 'hono/http-exception'

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HTTPException(400, { message: 'Expected a JSON object' })
  }
  return value as Record<string, unknown>
}
export function text(
  value: unknown,
  field: string,
  max: number,
  min = 1,
): string {
  if (typeof value !== 'string' || value.length < min || value.length > max) {
    throw new HTTPException(400, { message: `Invalid ${field}` })
  }
  return value
}
