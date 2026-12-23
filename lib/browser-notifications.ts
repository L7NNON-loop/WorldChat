'use client'

import { useSyncExternalStore } from 'react'

const PREF_KEY = 'worldchat:notifications-enabled'
const SERVER_SNAPSHOT: AlertSettings = {
  supported: false,
  permission: 'unsupported',
  prefOn: true,
  enabled: false,
  installed: false,
}

export type AlertPermission = 'unsupported' | 'default' | 'granted' | 'denied'

export type AlertSettings = {
  supported: boolean
  permission: AlertPermission
  prefOn: boolean
  /** Permission granted and the person left the preference on. */
  enabled: boolean
  installed: boolean
}

function permissionNow(): AlertPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission as AlertPermission
}

function prefNow(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) !== '0'
  } catch {
    return true
  }
}

function readSnapshot(): AlertSettings {
  const permission = permissionNow()
  const prefOn = prefNow()
  return {
    supported: permission !== 'unsupported',
    permission,
    prefOn,
    enabled: permission === 'granted' && prefOn,
    installed: typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches,
  }
}

let snapshot: AlertSettings = typeof window === 'undefined' ? SERVER_SNAPSHOT : readSnapshot()
const listeners = new Set<() => void>()

function publish() {
  snapshot = readSnapshot()
  listeners.forEach((listener) => listener())
}

let globalListenersBound = false
function bindGlobalListeners() {
  if (globalListenersBound || typeof window === 'undefined') return
  globalListenersBound = true
  // Permission can be changed from the browser's site settings while the app stays open.
  window.addEventListener('focus', publish)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') publish()
  })
}

function subscribe(listener: () => void) {
  bindGlobalListeners()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getSnapshot = () => snapshot
const getServerSnapshot = () => SERVER_SNAPSHOT

export function useAlertSettings(): AlertSettings {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/** Asks the browser for permission (only call from a click) and turns story/message alerts on. */
export async function enableAlerts(): Promise<AlertSettings> {
  if (typeof window === 'undefined' || !('Notification' in window)) return snapshot
  let permission = Notification.permission
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission()
    } catch {
      /* browsers can reject the prompt in embedded webviews */
    }
  }
  try {
    // Remember that the person wants alerts even if the browser blocked system notifications:
    // in-app alerts still show while the app is open.
    localStorage.setItem(PREF_KEY, '1')
  } catch {
    /* private mode can block storage */
  }
  publish()
  return snapshot
}

export function disableAlerts() {
  try {
    localStorage.setItem(PREF_KEY, '0')
  } catch {
    /* ignore */
  }
  publish()
}

/** True when alerts should be delivered right now. */
export function alertsActive() {
  const current = readSnapshot()
  return current.enabled
}

/** True when the person left alerts on, even if the browser blocked system notifications. */
export function alertsPrefOn() {
  return prefNow()
}

async function activeWorker(timeoutMs: number) {
  if (!('serviceWorker' in navigator)) return null
  try {
    const ready = navigator.serviceWorker.ready.then((registration) =>
      'showNotification' in registration ? registration : null,
    )
    const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs))
    return await Promise.race([ready, timeout])
  } catch {
    return null
  }
}

/**
 * Shows a system notification (Android/iOS/desktop) via the service worker so it survives
 * the app being in the background; falls back to the Notification API when no worker is ready.
 */
export async function showSystemNotification(input: {
  title: string
  body: string
  url: string
  tag: string
  icon?: string
  image?: string
}) {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (!alertsActive()) return
  if (Notification.permission !== 'granted') return

  const options: NotificationOptions & { renotify?: boolean } = {
    body: input.body,
    tag: input.tag,
    renotify: true,
    icon: input.icon || '/icon-192.png',
    badge: '/icon-192.png',
    ...(input.image ? { image: input.image } : {}),
    data: { url: input.url },
  }

  try {
    const registration = await activeWorker(1500)
    if (registration) {
      await registration.showNotification(input.title, options)
      return
    }
    // Chrome on Android only allows notifications from a service worker; the constructor below
    // is just a fallback for desktop browsers without an active worker.
    const notification = new Notification(input.title, options)
    notification.onclick = () => {
      window.focus()
      notification.close()
      if (window.location.pathname !== input.url) window.location.assign(input.url)
    }
  } catch {
    /* notification failures must never break the app */
  }
}
