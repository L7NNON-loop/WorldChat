'use client'

import { useEffect, useRef } from 'react'

const OVERLAY_KEY = '__wcOverlay'
let overlaySeq = 0

/**
 * Makes the phone/browser Back button close an overlay (modal, story viewer, photo viewer)
 * instead of leaving the screen behind it. While `active`, one history entry is added;
 * Back pops it and calls `onClose`, and closing from the UI removes the entry again.
 */
export function useBackToClose(active: boolean, onClose: () => void) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!active || typeof window === 'undefined') return
    const id = ++overlaySeq
    window.history.pushState({ ...(window.history.state ?? {}), [OVERLAY_KEY]: id }, '')

    const onPop = () => {
      if (window.history.state?.[OVERLAY_KEY] === id) return
      closeRef.current()
    }
    window.addEventListener('popstate', onPop)

    return () => {
      window.removeEventListener('popstate', onPop)
      // Drop our own entry when the overlay is closed from the UI. The deferred check lets React
      // Strict Mode's mount → cleanup → mount cycle hand over to the new entry instead of popping it.
      window.setTimeout(() => {
        if (window.history.state?.[OVERLAY_KEY] === id) window.history.back()
      }, 0)
    }
  }, [active])
}

type BackRouter = { back: () => void; push: (href: string) => void }

/** Use the real previous screen when there is one; otherwise open the fallback (home by default). */
export function goBackOr(router: BackRouter, fallback = '/') {
  if (typeof window !== 'undefined' && window.history.length > 1) router.back()
  else router.push(fallback)
}
