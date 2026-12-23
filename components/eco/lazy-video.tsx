'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'

/**
 * Poster-less video tile that only downloads its first frame once it approaches the
 * viewport, so long feeds and grids do not fetch metadata for dozens of videos up front.
 */
export function LazyVideo({
  src,
  className,
  style,
}: {
  src: string
  className?: string
  style?: CSSProperties
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || visible) return
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setVisible(true)
        observer.disconnect()
      },
      { rootMargin: '240px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [visible])

  return (
    <video
      ref={ref}
      {...(visible ? { src: `${src}#t=0.1` } : {})}
      className={className}
      style={style}
      muted
      playsInline
      preload="metadata"
      tabIndex={-1}
      aria-hidden
    />
  )
}
