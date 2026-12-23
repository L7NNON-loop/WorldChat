'use client'

import { useEffect, useRef } from 'react'
import { useAuth } from '@/lib/auth-context'
import { useAlertSettings } from '@/lib/browser-notifications'
import { dropPushSubscription, syncPushSubscription } from '@/lib/push-client'

/**
 * Keeps this device's Web Push subscription in sync with the person's notification
 * switch: registers it when alerts are on and removes it when they turn them off.
 */
export function PushSync() {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const settings = useAlertSettings()
  const syncing = useRef(false)

  const enabled = settings.enabled
  const prefOn = settings.prefOn
  const permission = settings.permission

  useEffect(() => {
    if (!uid) return
    if (!prefOn || permission !== 'granted') {
      void dropPushSubscription(uid)
      return
    }
    if (!enabled) return
    const sync = () => {
      if (syncing.current || document.visibilityState === 'hidden') return
      syncing.current = true
      void syncPushSubscription(uid).finally(() => {
        syncing.current = false
      })
    }
    sync()
    // Re-check the subscription when the app comes back: browsers may have rotated it
    // or the person may have cleared site data while the app was in the background.
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('focus', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('focus', sync)
    }
  }, [uid, enabled, prefOn, permission])

  return null
}
