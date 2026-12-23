'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { toast } from 'sonner'

type InstallEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export type InstallPlatform = 'ios' | 'android' | 'desktop'
export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable'

type InstallSnapshot = {
  canPrompt: boolean
  installed: boolean
  platform: InstallPlatform
  inAppBrowser: boolean
  dialogOpen: boolean
}

const SNOOZE_KEY = 'ecochat:install-snoozed-until'
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000
const AUTO_PROMPT_DELAY_MS = 6000

const SERVER_SNAPSHOT: InstallSnapshot = {
  canPrompt: false,
  installed: false,
  platform: 'desktop',
  inAppBrowser: false,
  dialogOpen: false,
}

let snapshot: InstallSnapshot = SERVER_SNAPSHOT
let deferred: InstallEvent | null = null
let initialized = false
let interacted = false
let autoTimer: number | null = null
const listeners = new Set<() => void>()

function publish(patch: Partial<InstallSnapshot>) {
  snapshot = { ...snapshot, ...patch }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const getSnapshot = () => snapshot
const getServerSnapshot = () => SERVER_SNAPSHOT

function detectPlatform(): { platform: InstallPlatform; inAppBrowser: boolean } {
  const ua = navigator.userAgent || ''
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  const ios = /iPad|iPhone|iPod/.test(ua) || touchMac
  const android = /Android/.test(ua)
  const inAppBrowser = /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|BytedanceWebview|Twitter|Snapchat|WhatsApp/i.test(ua)
  return { platform: ios ? 'ios' : android ? 'android' : 'desktop', inAppBrowser }
}

function isStandalone() {
  if (typeof window === 'undefined') return false
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || window.matchMedia('(display-mode: standalone)').matches
}

function isSnoozed() {
  try {
    const until = Number(localStorage.getItem(SNOOZE_KEY) ?? 0)
    return Number.isFinite(until) && until > Date.now()
  } catch {
    return false
  }
}

function clearAutoPrompt() {
  if (autoTimer !== null) {
    window.clearTimeout(autoTimer)
    autoTimer = null
  }
}

function scheduleAutoPrompt() {
  clearAutoPrompt()
  if (!deferred || snapshot.installed || snapshot.dialogOpen || snapshot.inAppBrowser || isSnoozed()) return
  autoTimer = window.setTimeout(() => {
    autoTimer = null
    if (!deferred || snapshot.installed || snapshot.dialogOpen || isSnoozed()) return
    if (document.visibilityState !== 'visible') return
    if (window.location.pathname.startsWith('/offline')) return
    // Never interrupt someone who is in the middle of filling in a form.
    const active = document.activeElement
    if (active instanceof HTMLElement && active.closest('input, textarea, select, [contenteditable="true"]')) return
    publish({ dialogOpen: true })
  }, AUTO_PROMPT_DELAY_MS)
}

export function openInstallDialog() {
  clearAutoPrompt()
  publish({ dialogOpen: true })
}

/** Closes the dialog without remembering it (used after a successful install). */
export function closeInstallDialog() {
  publish({ dialogOpen: false })
}

/** Closes the dialog and keeps the automatic invitation away for a week. */
export function dismissInstallDialog() {
  clearAutoPrompt()
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS))
  } catch {
    /* storage can be blocked in private mode */
  }
  publish({ dialogOpen: false })
}

export async function promptInstall(): Promise<InstallOutcome> {
  const event = deferred
  if (!event) return 'unavailable'
  deferred = null
  publish({ canPrompt: false })
  clearAutoPrompt()
  try {
    await event.prompt()
    const choice = await event.userChoice
    if (choice.outcome === 'accepted') {
      publish({ installed: true })
      try {
        localStorage.removeItem(SNOOZE_KEY)
      } catch {
        /* ignore */
      }
      return 'accepted'
    }
    return 'dismissed'
  } catch {
    return 'unavailable'
  }
}

function initInstallTracking() {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  const detected = detectPlatform()
  publish({
    platform: detected.platform,
    inAppBrowser: detected.inAppBrowser,
    installed: isStandalone(),
  })

  const onPrompt = (event: Event) => {
    event.preventDefault()
    deferred = event as InstallEvent
    publish({ canPrompt: true })
    if (interacted) scheduleAutoPrompt()
  }

  const onInstalled = () => {
    deferred = null
    clearAutoPrompt()
    publish({ canPrompt: false, installed: true })
    try {
      localStorage.removeItem(SNOOZE_KEY)
    } catch {
      /* ignore */
    }
    if (!snapshot.dialogOpen) {
      toast.success('WorldChat instalada.', { description: 'Já pode abri-la a partir do seu dispositivo.', id: 'ecochat-installed' })
    }
  }

  const onFirstInteraction = () => {
    if (interacted) return
    interacted = true
    if (deferred) scheduleAutoPrompt()
  }

  window.addEventListener('beforeinstallprompt', onPrompt)
  window.addEventListener('appinstalled', onInstalled)
  window.addEventListener('pointerdown', onFirstInteraction, { once: true, passive: true })
  window.addEventListener('keydown', onFirstInteraction, { once: true })
  window.addEventListener('touchstart', onFirstInteraction, { once: true, passive: true })

  const displayMode = window.matchMedia('(display-mode: standalone)')
  const onDisplayMode = () => {
    const standalone = isStandalone()
    publish({ installed: standalone })
    if (standalone) clearAutoPrompt()
  }
  displayMode.addEventListener('change', onDisplayMode)
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return
  const hadController = Boolean(navigator.serviceWorker.controller)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return
    toast('WorldChat atualizada', {
      id: 'ecochat-sw-update',
      description: 'Recarregue para ver a versão mais recente.',
      duration: 12000,
      action: { label: 'Recarregar', onClick: () => window.location.reload() },
    })
  })
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}

export function PwaRegister() {
  useEffect(() => {
    initInstallTracking()
    registerServiceWorker()
  }, [])
  return null
}

export function useInstallPrompt() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  return {
    ...state,
    /** Kept for older callers: native install prompt is only possible when the browser offers it. */
    available: state.canPrompt && !state.installed,
    install: promptInstall,
    openDialog: openInstallDialog,
    closeDialog: closeInstallDialog,
    dismissDialog: dismissInstallDialog,
    promptInstall,
  }
}
