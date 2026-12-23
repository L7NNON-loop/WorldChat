'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export type ConnectionStatus = 'online' | 'slow' | 'offline'

type NetworkInformationLike = {
  effectiveType?: string
  downlink?: number
  rtt?: number
  saveData?: boolean
  addEventListener?: (type: string, listener: () => void) => void
  removeEventListener?: (type: string, listener: () => void) => void
}

type ConnectionValue = {
  status: ConnectionStatus
  retrying: boolean
  effectiveType: string | null
  downlink: number | null
  rtt: number | null
  saveData: boolean
  retry: () => void
}

const PROBE_PATH = '/manifest.json'
const SLOW_LATENCY_MS = 2200
const PROBE_TIMEOUT_MS = 7000
const HEALTHY_INTERVAL_MS = 25_000
const OFFLINE_INTERVAL_MS = 8_000
const TICK_MS = 4_000

const DEFAULT_VALUE: ConnectionValue = {
  status: 'online',
  retrying: false,
  effectiveType: null,
  downlink: null,
  rtt: null,
  saveData: false,
  retry: () => {},
}

const ConnectionContext = createContext<ConnectionValue>(DEFAULT_VALUE)

function networkInfo(): NetworkInformationLike | undefined {
  if (typeof navigator === 'undefined') return undefined
  const nav = navigator as Navigator & {
    connection?: NetworkInformationLike
    mozConnection?: NetworkInformationLike
    webkitConnection?: NetworkInformationLike
  }
  return nav.connection ?? nav.mozConnection ?? nav.webkitConnection
}

type Hints = {
  effectiveType: string | null
  downlink: number | null
  rtt: number | null
  saveData: boolean
  slow: boolean
}

function readHints(): Hints {
  const info = networkInfo()
  const effectiveType = info?.effectiveType ?? null
  const downlink = typeof info?.downlink === 'number' ? info.downlink : null
  const rtt = typeof info?.rtt === 'number' ? info.rtt : null
  const saveData = Boolean(info?.saveData)
  const slow = Boolean(
    saveData ||
      effectiveType === 'slow-2g' ||
      effectiveType === '2g' ||
      (effectiveType === '3g' && ((downlink !== null && downlink < 0.8) || (rtt !== null && rtt > 700))) ||
      (rtt !== null && rtt > 1200),
  )
  return { effectiveType, downlink, rtt, saveData, slow }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<ConnectionStatus>('online')
  const [retrying, setRetrying] = useState(false)
  const [hints, setHints] = useState<Hints>({ effectiveType: null, downlink: null, rtt: null, saveData: false, slow: false })
  const statusRef = useRef<ConnectionStatus>('online')
  const hintsRef = useRef(hints)
  const lastProbeRef = useRef(0)
  const retryRef = useRef<() => void>(() => {})

  const applyStatus = useCallback((next: ConnectionStatus) => {
    statusRef.current = next
    setStatus(next)
  }, [])

  useEffect(() => {
    let cancelled = false
    let inFlight: AbortController | null = null
    let probeSeq = 0

    const syncHints = () => {
      const next = readHints()
      hintsRef.current = next
      if (!cancelled) setHints(next)
      return next
    }

    const probe = async (manual = false) => {
      if (cancelled) return
      const seq = ++probeSeq
      inFlight?.abort()
      const controller = new AbortController()
      inFlight = controller
      if (manual) setRetrying(true)
      const timeout = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
      const started = performance.now()
      const currentHints = syncHints()
      const isLatest = () => !cancelled && seq === probeSeq

      try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          if (manual) await wait(550)
          if (isLatest()) applyStatus('offline')
          return
        }

        // `ping` keeps the service worker out of the way so a cached shell cannot fake a connection.
        const response = await fetch(`${PROBE_PATH}?ping=${Date.now()}`, {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(`Pedido de verificação falhou (${response.status})`)
        const elapsed = performance.now() - started
        if (isLatest()) applyStatus(elapsed > SLOW_LATENCY_MS || currentHints.slow ? 'slow' : 'online')
      } catch {
        if (isLatest()) applyStatus('offline')
      } finally {
        window.clearTimeout(timeout)
        if (inFlight === controller) inFlight = null
        if (seq === probeSeq) {
          lastProbeRef.current = Date.now()
          if (!cancelled) setRetrying(false)
        }
      }
    }

    retryRef.current = () => {
      lastProbeRef.current = 0
      void probe(true)
    }

    const onOffline = () => {
      probeSeq += 1
      inFlight?.abort()
      inFlight = null
      lastProbeRef.current = Date.now()
      if (!cancelled) applyStatus('offline')
      setRetrying(false)
    }

    const onOnline = () => {
      lastProbeRef.current = 0
      void probe(true)
    }

    const onConnectionChange = () => {
      const next = syncHints()
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        applyStatus('offline')
        return
      }
      if (next.slow) applyStatus('slow')
      else void probe(false)
    }

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return
      const age = Date.now() - lastProbeRef.current
      const limit = statusRef.current === 'offline' ? OFFLINE_INTERVAL_MS : HEALTHY_INTERVAL_MS
      if (age >= limit) void probe(false)
    }

    const info = networkInfo()
    info?.addEventListener?.('change', onConnectionChange)
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisibility)

    const bootTimer = window.setTimeout(() => void probe(false), 700)
    const tickTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      const age = Date.now() - lastProbeRef.current
      if (statusRef.current === 'offline') {
        // navigator.onLine is unreliable on captive portals, so keep a slow heartbeat while visible.
        if (age >= OFFLINE_INTERVAL_MS) void probe(false)
      } else if (age >= HEALTHY_INTERVAL_MS) {
        void probe(false)
      }
    }, TICK_MS)

    return () => {
      cancelled = true
      inFlight?.abort()
      window.clearTimeout(bootTimer)
      window.clearInterval(tickTimer)
      info?.removeEventListener?.('change', onConnectionChange)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [applyStatus])

  useEffect(() => {
    document.documentElement.dataset.connection = status
  }, [status])

  const retry = useCallback(() => retryRef.current(), [])

  const value = useMemo<ConnectionValue>(
    () => ({
      status,
      retrying,
      effectiveType: hints.effectiveType,
      downlink: hints.downlink,
      rtt: hints.rtt,
      saveData: hints.saveData,
      retry,
    }),
    [status, retrying, hints, retry],
  )

  return <ConnectionContext.Provider value={value}>{children}</ConnectionContext.Provider>
}

export const useConnection = () => useContext(ConnectionContext)
