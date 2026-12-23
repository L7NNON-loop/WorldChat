'use client'

import { getSupabase } from './supabase/client'

const STORAGE_KEY = 'worldchat:device-trust:v1'
// Recognises the device again before the trust token lapses, so "was signed in here" keeps working.
const RENEW_BEFORE_MS = 30 * 24 * 60 * 60 * 1000

type StoredTrust = { token: string; exp: number }
type TrustStore = Record<string, StoredTrust>

const pending = new Set<string>()

function readStore(): TrustStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const store: TrustStore = {}
    for (const [uid, value] of Object.entries(parsed as Record<string, unknown>)) {
      const entry = value as StoredTrust | null
      if (entry && typeof entry.token === 'string' && typeof entry.exp === 'number' && entry.exp > Date.now()) {
        store[uid] = { token: entry.token, exp: entry.exp }
      }
    }
    return store
  } catch {
    return {}
  }
}

function writeStore(store: TrustStore) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    /* storage can be unavailable in private mode */
  }
}

/** Signed tokens proving this device has already been signed in to each saved account. */
export function deviceTrustTokens(): string[] {
  return Object.values(readStore()).map((entry) => entry.token)
}

/**
 * Registers this device as one where the account is signed in. Called whenever a session is
 * present, so a session that later ends (or an expired login) can still reset its own password here.
 */
export async function ensureDeviceTrust(uid: string): Promise<void> {
  if (!uid) return
  const current = readStore()[uid]
  if (current && current.exp - Date.now() > RENEW_BEFORE_MS) return
  if (pending.has(uid)) return
  pending.add(uid)
  try {
    const { data } = await getSupabase().auth.getSession()
    const accessToken = data.session?.access_token
    if (!accessToken) return
    const res = await fetch('/api/auth/device', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    })
    const body = (await res.json().catch(() => ({}))) as { token?: string; expiresAt?: number }
    if (!res.ok || !body.token || typeof body.expiresAt !== 'number') return
    const latest = readStore()
    latest[uid] = { token: body.token, exp: body.expiresAt }
    writeStore(latest)
  } catch {
    /* offline: the next session event tries again */
  } finally {
    pending.delete(uid)
  }
}
