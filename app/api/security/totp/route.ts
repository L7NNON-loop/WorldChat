import { NextResponse } from 'next/server'
import { bearerUser } from '@/lib/server/auth-helpers'
import { readTotpRecord } from '@/lib/server/totp-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await bearerUser(request)
  if (!user) return NextResponse.json({ message: 'Sessão inválida.' }, { status: 401 })
  const record = await readTotpRecord(user.id)
  return NextResponse.json({ enabled: Boolean(record?.enabled) })
}
