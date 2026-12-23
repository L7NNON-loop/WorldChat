'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isAdminAccount } from './constants'
import { supabaseConfigured } from './config'
import { syncAccountSession } from './accounts'
import { ensureDeviceTrust } from './device-trust'
import { clearRtdbCache, useRtdb } from './hooks'
import { PRESENCE_HEARTBEAT_MS, reportOfflineOnUnload, sendPresence } from './presence'
import { getSupabase } from './supabase/client'
import type { UserProfile } from './types'

export type AuthUser = { uid: string; email: string; emailVerified: boolean }

type AuthState = {
  user: AuthUser | null
  profile: UserProfile | null
  isAdmin: boolean
  loading: boolean
}

const AuthContext = createContext<AuthState>({ user: null, profile: null, isAdmin: false, loading: true })

type SessionUser = { id: string; email?: string | null; email_confirmed_at?: string | null }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [sessionChecked, setSessionChecked] = useState(!supabaseConfigured)
  const [profileTimeout, setProfileTimeout] = useState(false)
  const { data: profile } = useRtdb<UserProfile>(user ? `users/${user.uid}` : null)

  useEffect(() => {
    if (!supabaseConfigured) return
    const supabase = getSupabase()
    let lastUid: string | null = null

    const apply = (session: Session | null) => {
      const sessionUser = (session?.user as SessionUser | undefined) ?? null
      if (session) {
        syncAccountSession(session)
        void ensureDeviceTrust(session.user.id)
      }
      const nextUid = sessionUser?.id ?? null
      if (lastUid !== nextUid) {
        if (lastUid !== null) clearRtdbCache()
        lastUid = nextUid
      }
      setUser(
        nextUid && sessionUser
          ? { uid: nextUid, email: sessionUser.email ?? '', emailVerified: Boolean(sessionUser.email_confirmed_at) }
          : null,
      )
      setSessionChecked(true)
      if (nextUid && document.visibilityState === 'visible') void sendPresence(true)
    }

    supabase.auth.getSession().then(({ data }) => apply(data.session ?? null))
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      apply(session ?? null)
    })
    return () => {
      subscription.subscription.unsubscribe()
    }
  }, [])

  const uid = user?.uid ?? null
  // Keeps last_seen fresh while the app is visible and reports "inactive" as soon as it leaves the foreground.
  useEffect(() => {
    if (!uid || !supabaseConfigured) return
    const onVisibility = () => {
      void sendPresence(document.visibilityState === 'visible')
    }
    const onPageHide = () => reportOfflineOnUnload()
    const onShow = () => {
      if (document.visibilityState === 'visible') void sendPresence(true)
    }
    const beat = window.setInterval(() => {
      if (document.visibilityState === 'visible') void sendPresence(true)
    }, PRESENCE_HEARTBEAT_MS)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', onShow)
    return () => {
      window.clearInterval(beat)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onShow)
    }
  }, [uid])

  // A freshly registered account gets its profile row from the signup trigger; wait briefly for it.
  useEffect(() => {
    if (!user || profile) {
      setProfileTimeout(false)
      return
    }
    const timer = setTimeout(() => setProfileTimeout(true), 2500)
    return () => clearTimeout(timer)
  }, [user, profile])

  const isAdmin = isAdminAccount({ email: user?.email || profile?.email, username: profile?.username })
  const loading = !sessionChecked || (Boolean(user) && !profile && !profileTimeout)

  return <AuthContext.Provider value={{ user, profile, isAdmin, loading }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
