import crypto from 'node:crypto'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export const TOTP_PERIOD_SECONDS = 30
export const TOTP_DIGITS = 6

export function base32Encode(buffer: Buffer): string {
  let bits = 0
  let value = 0
  let output = ''
  for (const byte of buffer) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31]
  return output
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '')
  let bits = 0
  let value = 0
  const bytes: number[] = []
  for (const char of clean) {
    const index = ALPHABET.indexOf(char)
    if (index === -1) throw new Error('Invalid base32 secret')
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20))
}

export function totpUri(account: string, secret: string, issuer = 'WorldChat'): string {
  const label = `${issuer}:${account}`
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  })
  return `otpauth://totp/${encodeURIComponent(label)}?${params.toString()}`
}

export function totpCodeAt(secret: string, counter: number): string {
  const key = base32Decode(secret)
  const message = Buffer.alloc(8)
  message.writeUInt32BE(Math.floor(counter / 0x100000000), 0)
  message.writeUInt32BE(counter >>> 0, 4)
  const digest = crypto.createHmac('sha1', key).update(message).digest()
  const offset = digest[digest.length - 1] & 0x0f
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff)
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0')
}

/** Accepts the current 30-second step plus one step of clock drift on either side. */
export function verifyTotp(
  secret: string,
  token: string,
  options: { afterStep?: number | null; window?: number } = {},
): { ok: boolean; step?: number } {
  if (!/^\d{6}$/.test(token)) return { ok: false }
  const window = options.window ?? 1
  const currentStep = Math.floor(Date.now() / 1000 / TOTP_PERIOD_SECONDS)
  for (let offset = -window; offset <= window; offset += 1) {
    const step = currentStep + offset
    if (options.afterStep != null && step <= options.afterStep) continue
    const expected = totpCodeAt(secret, step)
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token))) return { ok: true, step }
  }
  return { ok: false }
}

function encryptionKey(): Buffer {
  const material = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_JWT_SECRET || ''
  return crypto.createHash('sha256').update(`worldchat:totp:${material}`).digest()
}

export function encryptTotpSecret(secret: string): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv)
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${data.toString('base64url')}`
}

export function decryptTotpSecret(payload: string): string | null {
  try {
    const [ivPart, tagPart, dataPart] = payload.split('.')
    if (!ivPart || !tagPart || !dataPart) return null
    const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivPart, 'base64url'))
    decipher.setAuthTag(Buffer.from(tagPart, 'base64url'))
    return Buffer.concat([decipher.update(Buffer.from(dataPart, 'base64url')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}
