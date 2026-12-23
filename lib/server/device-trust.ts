import { createHmac, timingSafeEqual } from 'node:crypto'

const VERSION = 'v1'
export const DEVICE_TRUST_TTL_MS = 180 * 24 * 60 * 60 * 1000
const MAX_TOKEN_LENGTH = 4096

function signingKey(): string {
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim()
  if (!key) throw new Error('Device trust signing key is not configured')
  return key
}

function sign(payload: string) {
  return createHmac('sha256', signingKey()).update(`worldchat-device-trust:${VERSION}:${payload}`).digest('base64url')
}

/**
 * Issues a signed proof that a device has a valid session for an account. It is only minted
 * from an authenticated request and the account id cannot be changed without the server key.
 */
export function issueDeviceTrustToken(uid: string): { token: string; expiresAt: number } {
  const now = Date.now()
  const expiresAt = now + DEVICE_TRUST_TTL_MS
  const payload = Buffer.from(JSON.stringify({ uid, iat: now, exp: expiresAt })).toString('base64url')
  return { token: `${VERSION}.${payload}.${sign(payload)}`, expiresAt }
}

/** Returns the account bound to a valid, unexpired device trust token, or null. */
export function readDeviceTrustToken(raw: unknown): { uid: string; exp: number } | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_TOKEN_LENGTH) return null
  const parts = raw.split('.')
  if (parts.length !== 3 || parts[0] !== VERSION) return null
  const [, payload, signature] = parts
  if (!payload || !signature) return null

  const expected = Buffer.from(sign(payload))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { uid?: unknown; exp?: unknown }
    if (typeof data.uid !== 'string' || !data.uid || typeof data.exp !== 'number' || data.exp <= Date.now()) return null
    return { uid: data.uid, exp: data.exp }
  } catch {
    return null
  }
}
