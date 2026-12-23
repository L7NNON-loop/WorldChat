import { createHash, randomUUID } from 'node:crypto'
import { EncryptJWT, jwtDecrypt } from 'jose'

const ISSUER = 'worldchat'
const AUDIENCE = 'password-help'
const TTL = '15m'

function secretKey(): Uint8Array {
  const secret = (process.env.SUPABASE_JWT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!secret) throw new Error('Password help secret is not configured')
  return createHash('sha256').update(`wc-help-reset:${secret}`).digest()
}

/** Seals the desired new password in a short-lived token that only this server can open. */
export async function createHelpResetToken(uid: string, password: string) {
  const jti = randomUUID()
  const token = await new EncryptJWT({ pw: password })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(uid)
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime(TTL)
    .encrypt(secretKey())
  return { token, jti }
}

export async function readHelpResetToken(token: string): Promise<{ uid: string; password: string; jti: string } | null> {
  try {
    const { payload } = await jwtDecrypt(token, secretKey(), { issuer: ISSUER, audience: AUDIENCE })
    if (!payload.sub || typeof payload.pw !== 'string' || typeof payload.jti !== 'string') return null
    if (payload.pw.length < 6 || payload.pw.length > 72) return null
    return { uid: payload.sub, password: payload.pw, jti: payload.jti }
  } catch {
    return null
  }
}
