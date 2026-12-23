import { NextResponse } from 'next/server'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { bearerUser } from '@/lib/server/auth-helpers'
import { issueDeviceTrustToken } from '@/lib/server/device-trust'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Marks the requesting device as one where the signed-in account can later reset its own
 * password without email. Only a valid session can obtain this token for its own account.
 */
export async function POST(request: Request) {
  if (!allowRequest(`device:${clientIp(request)}`, 30, 10 * 60 * 1000)) {
    return NextResponse.json({ message: 'Muitas tentativas. Tente novamente mais tarde.' }, { status: 429 })
  }

  const user = await bearerUser(request)
  if (!user) return NextResponse.json({ message: 'Sessão inválida.' }, { status: 401 })

  try {
    const { token, expiresAt } = issueDeviceTrustToken(user.id)
    return NextResponse.json({ token, expiresAt })
  } catch {
    return NextResponse.json({ message: 'Não foi possível registar este dispositivo.' }, { status: 500 })
  }
}
