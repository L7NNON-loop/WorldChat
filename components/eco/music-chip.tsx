'use client'

import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { Music2, Pause, Play } from 'lucide-react'
import type { StoryMusic } from '@/lib/types'
import { cn } from '@/lib/utils'

type ActiveAudio = { audio: HTMLAudioElement; stop: () => void }
let activeAudio: ActiveAudio | null = null

/** Pauses whichever music preview is currently playing on the page. */
export function stopActiveAudio() {
  if (!activeAudio) return
  activeAudio.audio.pause()
  activeAudio.stop()
  activeAudio = null
}

/**
 * Plays a short track preview while the element that owns it stays on screen.
 * Leaving the viewport, hiding the tab or unmounting the owner stops the sound.
 */
function useAudioPreview(music: StoryMusic, observeRef?: RefObject<Element | null>) {
  const [playing, setPlaying] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const hostRef = useRef<HTMLButtonElement>(null)

  const pause = () => {
    const audio = audioRef.current
    if (!audio) return
    audio.pause()
    setPlaying(false)
    if (activeAudio?.audio === audio) activeAudio = null
  }

  useEffect(() => {
    return () => {
      const audio = audioRef.current
      if (!audio) return
      audio.pause()
      if (activeAudio?.audio === audio) activeAudio = null
    }
  }, [])

  useEffect(() => {
    if (!playing) return
    const audio = audioRef.current
    const target = observeRef?.current ?? hostRef.current
    if (!audio || !target) return
    const halt = () => {
      audio.pause()
      setPlaying(false)
      if (activeAudio?.audio === audio) activeAudio = null
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) halt()
      },
      { threshold: 0.15 },
    )
    io.observe(target)
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') halt()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [playing, observeRef])

  function toggle(e?: MouseEvent) {
    e?.preventDefault()
    e?.stopPropagation()
    if (!audioRef.current) {
      const audio = new Audio(music.preview)
      audio.volume = 0.85
      audio.onended = () => {
        setPlaying(false)
        if (activeAudio?.audio === audio) activeAudio = null
      }
      audioRef.current = audio
    }
    const audio = audioRef.current
    if (playing) {
      pause()
      return
    }
    stopActiveAudio()
    activeAudio = { audio, stop: () => setPlaying(false) }
    audio
      .play()
      .then(() => setPlaying(true))
      .catch(() => {
        setPlaying(false)
        if (activeAudio?.audio === audio) activeAudio = null
      })
  }

  return { playing, toggle, hostRef }
}

/**
 * Slim single-line music credit used in post headers:
 * note icon · title · artist · play button.
 */
export function MusicNote({
  music,
  observeRef,
  className,
}: {
  music: StoryMusic
  /** Element whose visibility controls playback; defaults to the chip itself. */
  observeRef?: RefObject<Element | null>
  className?: string
}) {
  const { playing, toggle, hostRef } = useAudioPreview(music, observeRef)
  return (
    <button
      ref={hostRef}
      type="button"
      onClick={toggle}
      onDoubleClick={(e) => e.stopPropagation()}
      className={cn(
        'group/music flex h-6 max-w-full items-center gap-1.5 rounded-full border border-border/80 bg-muted/60 pl-2 pr-1 text-left text-[11px] leading-none transition hover:border-primary/40 hover:bg-primary/[0.07]',
        className,
      )}
      aria-label={playing ? `Pausar ${music.title} de ${music.artist}` : `Ouvir ${music.title} de ${music.artist}`}
    >
      <Music2 className="size-3 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 truncate font-semibold text-foreground">{music.title}</span>
      <span className="min-w-0 shrink truncate text-muted-foreground">· {music.artist}</span>
      <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition group-hover/music:bg-primary">
        {playing ? <Pause className="size-2.5 fill-current" /> : <Play className="size-2.5 fill-current" />}
      </span>
    </button>
  )
}

/** Compact "now playing" pill with a playable preview of the track. */
export function MusicPill({
  music,
  dark,
  className,
}: {
  music: StoryMusic
  dark?: boolean
  className?: string
}) {
  const { playing, toggle, hostRef } = useAudioPreview(music)

  return (
    <button
      ref={hostRef}
      type="button"
      onClick={toggle}
      onDoubleClick={(e) => e.stopPropagation()}
      className={cn(
        'flex max-w-full items-center gap-2.5 rounded-full py-1 pl-1 pr-3.5 text-left text-xs font-semibold backdrop-blur transition',
        dark
          ? 'bg-background/20 text-background hover:bg-background/30'
          : 'border bg-card/95 text-foreground shadow-sm hover:bg-card',
        className,
      )}
      aria-label={playing ? `Pausar ${music.title}` : `Ouvir ${music.title} de ${music.artist}`}
    >
      <span className="relative size-8 shrink-0 overflow-hidden rounded-full bg-muted">
        {music.artwork && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={music.artwork} alt="" className="size-full object-cover" />
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-foreground/40 text-background">
          {playing ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current" />}
        </span>
      </span>
      <span className="min-w-0">
        <span className="block max-w-[180px] truncate leading-tight">{music.title}</span>
        <span className={cn('block max-w-[180px] truncate text-[11px] font-medium', dark ? 'text-background/75' : 'text-muted-foreground')}>
          {music.artist}
        </span>
      </span>
    </button>
  )
}
