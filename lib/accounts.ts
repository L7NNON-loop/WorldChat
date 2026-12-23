'use client'

import type { Session } from '@supabase/supabase-js'
import { sendPresence } from './presence'
import { getSupabase } from './supabase/client'

export type SavedAccount = {
  uid: string
  email: string
  name?: string
  username?: string
  avatar?: string
  refreshToken: string
}

const STORAGE_KEY = 'worldchat:accounts:v1'
export const MAX_ACCOUNTS = 2

function readAccounts(): SavedAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (item): item is SavedAccount =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as SavedAccount).uid === 'string' &&
          typeof (item as SavedAccount).refreshToken === 'string',
      )
      .slice(0, MAX_ACCOUNTS)
  } catch {
    return []
  }
}

function writeAccounts(list: SavedAccount[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_ACCOUNTS)))
  } catch {
    /* storage can be unavailable in private mode */
  }
}

function sessionMeta(session: Session): Omit<SavedAccount, 'refreshToken'> {
  const user = session.user
  const meta = (user.user_metadata ?? {}) as { name?: string; full_name?: string; avatar_url?: string }
  return {
    uid: user.id,
    email: user.email ?? '',
    name: meta.name ?? meta.full_name,
    avatar: meta.avatar_url,
  }
}

function uidFromToken(token: string) {
  try {
    const payload = token.split('.')[1] ?? ''
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    return String((JSON.parse(json) as { sub?: string }).sub ?? '')
  } catch {
    return ''
  }
}

export function savedAccounts(): SavedAccount[] {
  return readAccounts()
}

export function forgetSavedAccount(uid: string) {
  writeAccounts(readAccounts().filter((account) => account.uid !== uid))
}

export function clearSavedAccounts() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

/** Keeps the stored refresh token in sync after sign-in and refresh-token rotation. */
export function syncAccountSession(session: Session | null | undefined) {
  if (!session?.user || !session.refresh_token) return
  const list = readAccounts()
  const existing = list.find((account) => account.uid === session.user.id)
  if (existing) {
    existing.refreshToken = session.refresh_token
    if (session.user.email) existing.email = session.user.email
    writeAccounts(list)
    return
  }
  if (list.length >= MAX_ACCOUNTS) return
  writeAccounts([...list, { ...sessionMeta(session), refreshToken: session.refresh_token }])
}

export function updateSavedAccount(
  uid: string,
  patch: Partial<Pick<SavedAccount, 'name' | 'username' | 'avatar' | 'email'>>,
) {
  const list = readAccounts()
  const target = list.find((account) => account.uid === uid)
  if (!target) return
  Object.assign(target, patch)
  writeAccounts(list)
}

/** Signs into another account and makes it the active one, keeping at most two accounts. */
export async function addAccount(identifier: string, password: string) {
  const supabase = getSupabase()
  const current = (await supabase.auth.getSession()).data.session
  if (current) syncAccountSession(current)
  if (current) await sendPresence(false)

  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: identifier.trim(), password }),
  })
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string
    refresh_token?: string
    message?: string
  }
  if (!res.ok || !data.access_token || !data.refresh_token) {
    throw new Error(data.message || 'Não foi possível entrar nessa conta.')
  }

  const newUid = uidFromToken(data.access_token)
  const list = readAccounts()
  if (newUid && !list.some((account) => account.uid === newUid) && list.length >= MAX_ACCOUNTS) {
    throw new Error('Só pode ter até 2 contas neste dispositivo. Remova uma conta antes de adicionar outra.')
  }

  const { data: sessionData, error } = await supabase.auth.setSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
  })
  if (error || !sessionData.session) throw new Error('Não foi possível mudar para essa conta.')
  syncAccountSession(sessionData.session)
  await rememberProfile(sessionData.session.user.id)
  return sessionData.session
}

export async function switchAccount(uid: string) {
  const supabase = getSupabase()
  const current = (await supabase.auth.getSession()).data.session
  if (current) syncAccountSession(current)
  if (current) await sendPresence(false)
  const target = readAccounts().find((account) => account.uid === uid)
  if (!target) throw new Error('Esta conta já não está guardada neste dispositivo.')
  const { data, error } = await supabase.auth.refreshSession({ refresh_token: target.refreshToken })
  if (error || !data.session) {
    forgetSavedAccount(uid)
    throw new Error('A sessão dessa conta expirou. Entre novamente com o email e a palavra-passe.')
  }
  syncAccountSession(data.session)
  await rememberProfile(data.session.user.id)
  return data.session
}

async function rememberProfile(uid: string) {
  const supabase = getSupabase()
  const { data } = await supabase.from('profiles').select('name, username, avatar').eq('id', uid).maybeSingle()
  if (!data) return
  const row = data as { name?: string; username?: string; avatar?: string }
  updateSavedAccount(uid, { name: row.name, username: row.username, avatar: row.avatar })
}
