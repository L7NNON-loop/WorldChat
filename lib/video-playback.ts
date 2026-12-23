const EVENT = 'wc:video-play'

/** Tells every other inline player on screen that this video just started playing. */
export function announceVideoPlayback(id: string) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: id }))
}

/** Pauses this player when a different video starts playing. */
export function onOtherVideoPlayback(id: string, pause: () => void) {
  if (typeof window === 'undefined') return () => {}
  const listener = (event: Event) => {
    if ((event as CustomEvent<string>).detail !== id) pause()
  }
  window.addEventListener(EVENT, listener)
  return () => window.removeEventListener(EVENT, listener)
}
