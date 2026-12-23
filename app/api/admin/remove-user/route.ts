import { NextResponse } from 'next/server'
import { bearerUser } from '@/lib/server/auth-helpers'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Permanently removes an account: its rows are purged and the sign-in is deleted. Administrators only. */
export async function POST(request: Request) {
  const caller = await bearerUser(request)
  if (!caller) return NextResponse.json({ message: 'Sessão inválida.' }, { status: 401 })

  const admin = createAdminClient()
  const { data: callerPrivate } = await admin.from('profile_private').select('is_admin').eq('user_id', caller.id).maybeSingle()
  if (!callerPrivate?.is_admin) return NextResponse.json({ message: 'Acesso restrito.' }, { status: 403 })

  const body = (await request.json().catch(() => null)) as { uid?: unknown } | null
  const uid = typeof body?.uid === 'string' ? body.uid.trim() : ''
  if (!UUID_RE.test(uid)) return NextResponse.json({ message: 'Conta inválida.' }, { status: 400 })
  if (uid === caller.id) return NextResponse.json({ message: 'Não pode remover a sua própria conta.' }, { status: 400 })

  const { error: purgeError } = await admin.rpc('admin_purge_user', { p_uid: uid })
  if (purgeError) {
    return NextResponse.json({ message: 'Não foi possível remover os dados da conta.' }, { status: 500 })
  }

  const { error: authError } = await admin.auth.admin.deleteUser(uid)
  if (authError) {
    return NextResponse.json({ message: 'Os dados foram removidos, mas não foi possível apagar o acesso da conta.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
