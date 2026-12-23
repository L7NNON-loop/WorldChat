'use client'

import { use, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { LogoMark } from '@/components/eco/logo'
import { recordReferralClick } from '@/lib/api'
import { supabaseConfigured } from '@/lib/config'

/** Counts a referral link click once per browser session, then opens the app with the invite code. */
export default function ReferralRedirect({ params }: { params: Promise<{ uid: string }> }) {
  const { uid } = use(params)
  const router = useRouter()
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const key = `eco-ref-${uid}`
    let counted = false
    try {
      counted = sessionStorage.getItem(key) === '1'
    } catch {
      counted = false
    }
    const log =
      supabaseConfigured && !counted
        ? recordReferralClick(uid)
            .then(() => {
              try {
                sessionStorage.setItem(key, '1')
              } catch {
                // private mode: ignore storage errors
              }
            })
            .catch(() => undefined)
        : Promise.resolve()
    log.finally(() => router.replace(`/?ref=${encodeURIComponent(uid)}`))
  }, [router, uid])

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <LogoMark className="size-12 animate-pulse" />
      <p className="text-sm text-muted-foreground">A abrir a WorldChat…</p>
    </main>
  )
}
