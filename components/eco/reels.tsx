'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Eye,
  Heart,
  MessageCircle,
  Play,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { recordView } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { activeAd, formatCount, postKind, safeMediaFilter, totalViews } from '@/lib/constants'
import { usePosts, useUser } from '@/lib/hooks'
import type { Post } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from './avatar'
import { FollowPill } from './follow-button'
import { EmptyState, Processing } from './modal'
import { AdEmblem, Caption, CommentsSheet, ReactionButton, usePostSocial } from './post-card'

export function ReelsView() {
  const { posts, loading } = usePosts()
  const reels = useMemo(() => posts.filter((p) => postKind(p) === 'video'), [posts])
  const [muted, setMuted] = useState(true)
  const [activeId, setActiveId] = useState<string | null>(null)
  const sectionRefs = useRef(new Map<string, HTMLElement>())

  const activeIndex = Math.max(
    0,
    reels.findIndex((r) => r.id === activeId),
  )

  const registerSection = useCallback((id: string, el: HTMLElement | null) => {
    if (el) sectionRefs.current.set(id, el)
    else sectionRefs.current.delete(id)
  }, [])

  const goToIndex = useCallback(
    (index: number, smooth = true) => {
      if (!reels.length) return
      const wrapped = ((index % reels.length) + reels.length) % reels.length
      const target = reels[wrapped]
      sectionRefs.current.get(target.id)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
    },
    [reels],
  )

  const activate = useCallback((id: string) => {
    setActiveId((current) => (current === id ? current : id))
  }, [])

  // Starts on the reel named in the URL hash (shared links), otherwise on the first one.
  useEffect(() => {
    if (loading || !reels.length) return
    const hash = window.location.hash.slice(1)
    const target = reels.find((r) => r.id === hash) ?? reels.find((r) => r.id === activeId) ?? reels[0]
    setActiveId((current) => (current === target.id ? current : target.id))
    if (hash && target.id === hash) {
      const timer = setTimeout(() => sectionRefs.current.get(hash)?.scrollIntoView({ block: 'start' }), 60)
      return () => clearTimeout(timer)
    }
  }, [loading, reels, activeId])

  // When a reel finishes it jumps to the next one; the last reel wraps back to the first.
  const handleEnded = useCallback(
    (id: string) => {
      const index = reels.findIndex((r) => r.id === id)
      if (index === -1) return
      if (reels.length === 1) {
        const video = sectionRefs.current.get(id)?.querySelector('video')
        if (video) {
          video.currentTime = 0
          void video.play().catch(() => {})
        }
        return
      }
      const nextIndex = (index + 1) % reels.length
      goToIndex(nextIndex, nextIndex > index)
    },
    [goToIndex, reels],
  )

  // Keyboard navigation on desktop, ignored while typing or with a sheet open.
  useEffect(() => {
    if (!reels.length) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (document.querySelector('[aria-modal="true"]')) return
      const down = event.key === 'ArrowDown' || event.key === 'PageDown'
      const up = event.key === 'ArrowUp' || event.key === 'PageUp'
      if (!down && !up) return
      event.preventDefault()
      goToIndex(activeIndex + (down ? 1 : -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeIndex, goToIndex, reels.length])

  if (loading) return <div className="on-stage flex h-dvh items-center justify-center bg-foreground"><Processing label="A carregar reels..." /></div>
  if (!reels.length)
    return (
      <EmptyState
        icon={<Clapperboard className="size-8" strokeWidth={1.5} />}
        title="Ainda sem reels"
        text="Publique um vídeo para que apareça aqui como reel."
      />
    )

  return (
    <div className="on-stage relative bg-foreground">
      <h1 className="sr-only">Reels</h1>
      <p className="pointer-events-none absolute left-1/2 top-[max(0.75rem,env(safe-area-inset-top))] z-30 -translate-x-1/2 rounded-full border border-background/15 bg-foreground/55 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-background backdrop-blur">
        Reels · Vídeos curtos
      </p>
      <div
        data-reels-scroller
        className="no-scrollbar h-[calc(100dvh-5.75rem-env(safe-area-inset-bottom))] snap-y snap-mandatory overflow-y-scroll overscroll-contain bg-foreground md:h-dvh"
        style={{ scrollSnapStop: 'always' }}
      >
        {reels.map((reel, index) => (
          <Reel
            key={reel.id}
            post={reel}
            active={reel.id === activeId}
            near={Math.abs(index - activeIndex) <= 1}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            onActivate={activate}
            onEnded={handleEnded}
            registerSection={registerSection}
          />
        ))}
      </div>

      {reels.length > 1 && (
        <div className="absolute bottom-[max(6.5rem,calc(env(safe-area-inset-bottom)+6.5rem))] right-4 z-30 hidden flex-col gap-2 md:flex">
          <button
            type="button"
            onClick={() => goToIndex(activeIndex - 1)}
            aria-label="Reel anterior"
            className="flex size-10 items-center justify-center rounded-full border border-background/20 bg-foreground/65 text-background backdrop-blur transition hover:bg-foreground"
          >
            <ChevronUp className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => goToIndex(activeIndex + 1)}
            aria-label="Próximo reel"
            className="flex size-10 items-center justify-center rounded-full border border-background/20 bg-foreground/65 text-background backdrop-blur transition hover:bg-foreground"
          >
            <ChevronDown className="size-5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  )
}

function Reel({
  post,
  active,
  near,
  muted,
  onToggleMute,
  onActivate,
  onEnded,
  registerSection,
}: {
  post: Post
  active: boolean
  near: boolean
  muted: boolean
  onToggleMute: () => void
  onActivate: (id: string) => void
  onEnded: (id: string) => void
  registerSection: (id: string, el: HTMLElement | null) => void
}) {
  const { user } = useAuth()
  const { user: author } = useUser(post.uid)
  const social = usePostSocial(post)
  const ad = activeAd(post)
  const section = useRef<HTMLElement | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const viewed = useRef(false)
  const lastTap = useRef(0)
  const tapTimer = useRef<number | null>(null)
  const [comments, setComments] = useState(false)
  const [burst, setBurst] = useState(0)
  const [paused, setPaused] = useState(false)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const el = section.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) onActivate(post.id)
      },
      { threshold: [0.6] },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [onActivate, post.id])

  useEffect(() => {
    const el = video.current
    if (!el) return
    if (active) {
      setPaused(false)
      // Autoplay with sound can be refused until a tap; surface the pause control instead of a frozen frame.
      void el
        .play()
        .then(() => {
          if (active) setPaused(false)
        })
        .catch(() => {
          if (active) setPaused(true)
        })
      if (user && !viewed.current) {
        viewed.current = true
        void recordView(post.id, user.uid).catch(() => {})
      }
    } else {
      el.pause()
      el.currentTime = 0
      setPaused(false)
      setProgress(0)
    }
  }, [active, post.id, user])

  useEffect(() => {
    const onVisibility = () => {
      const el = video.current
      if (!el || !active) return
      if (document.visibilityState === 'visible') {
        if (!paused) void el.play().catch(() => {})
      } else {
        el.pause()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [active, paused])

  useEffect(() => {
    const el = video.current
    return () => {
      el?.pause()
    }
  }, [])

  useEffect(() => {
    return () => {
      if (tapTimer.current) window.clearTimeout(tapTimer.current)
    }
  }, [])

  function togglePlayback() {
    const el = video.current
    if (!el) return
    if (el.paused) {
      setPaused(false)
      void el.play().catch(() => {})
    } else {
      setPaused(true)
      el.pause()
    }
  }

  function handleTap() {
    const now = Date.now()
    // Two quick taps like the reel; a single tap toggles play/pause.
    if (now - lastTap.current < 300) {
      lastTap.current = 0
      if (tapTimer.current) {
        window.clearTimeout(tapTimer.current)
        tapTimer.current = null
      }
      setBurst(Date.now())
      if (!social.mine) social.react('love')
      return
    }
    lastTap.current = now
    if (tapTimer.current) window.clearTimeout(tapTimer.current)
    tapTimer.current = window.setTimeout(() => {
      tapTimer.current = null
      togglePlayback()
    }, 240)
  }

  function handleEnded() {
    video.current?.pause()
    onEnded(post.id)
  }

  function handleTimeUpdate() {
    const el = video.current
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return
    setProgress(Math.min(100, Math.max(0, (el.currentTime / el.duration) * 100)))
  }

  return (
    <section
      id={post.id}
      ref={(el) => {
        section.current = el
        registerSection(post.id, el)
      }}
      className="relative flex h-full snap-start snap-always items-center justify-center text-background"
      aria-label={author?.username ? `Reel de @${author.username}` : 'Reel'}
    >
      <div className="relative h-full w-full max-w-[420px] overflow-hidden md:my-4 md:h-[calc(100%-2rem)] md:rounded-xl">
        <video
          ref={video}
          src={post.mediaUrl ?? ''}
          className="size-full object-cover"
          style={safeMediaFilter(post.mediaFilter) ? { filter: safeMediaFilter(post.mediaFilter) } : undefined}
          muted={muted}
          playsInline
          preload={active ? 'auto' : near ? 'metadata' : 'none'}
          disablePictureInPicture
          onClick={handleTap}
          onEnded={handleEnded}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleTimeUpdate}
        />

        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[3px] bg-background/20" aria-hidden>
          <div
            className="h-full bg-background transition-[width] duration-150 ease-linear"
            style={{ width: `${active ? progress : 0}%` }}
          />
        </div>

        {paused && active && (
          <span
            className="pointer-events-none absolute left-1/2 top-1/2 flex size-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-foreground/45 text-background backdrop-blur-sm"
            aria-hidden
          >
            <Play className="size-9 translate-x-0.5 fill-current" />
          </span>
        )}

        {burst > 0 && (
          <Heart
            key={burst}
            className="pointer-events-none absolute left-1/2 top-1/2 size-28 -translate-x-1/2 -translate-y-1/2 animate-pop-heart fill-background"
            aria-hidden
          />
        )}

        <button
          type="button"
          onClick={onToggleMute}
          className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 rounded-full bg-foreground/50 p-2 text-background"
          aria-label={muted ? 'Ativar som' : 'Silenciar'}
          aria-pressed={!muted}
        >
          {muted ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
        </button>

        {ad && (
          <div className="absolute left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 max-w-[70%]">
            <AdEmblem sponsor={ad.sponsor} location={ad.location} className="border-background/30 bg-foreground/55 text-background" />
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-foreground/85 to-transparent" aria-hidden />

        <div className="pointer-events-none absolute inset-x-0 bottom-5 z-10 flex items-end justify-between gap-3 px-4">
          <div className="flex min-w-0 flex-1 flex-col gap-2 pb-0">
            <div className="flex items-center gap-2">
              <Link href={`/u/${author?.username ?? ''}`} className="pointer-events-auto flex items-center gap-2">
                <Avatar user={author} size={32} />
                <UserName user={author} className="text-sm" />
              </Link>
              <FollowPill
                target={author}
                className="pointer-events-auto border-background/50 bg-background/15 text-background hover:bg-background hover:text-foreground"
              />
            </div>
            {post.caption && (
              <p className="line-clamp-2 text-sm leading-relaxed">
                <Caption text={post.caption} />
              </p>
            )}
            <span className="flex items-center gap-1 text-xs opacity-80">
              <Eye className="size-3.5" aria-hidden /> {formatCount(totalViews(post))} visualizações
            </span>
          </div>

          <div className="pointer-events-auto flex shrink-0 flex-col items-center gap-5 pb-0">
            <div className="flex flex-col items-center gap-1 text-xs font-semibold">
              <ReactionButton mine={social.mine} onReact={social.react} dark align="end" />
              {formatCount(social.likeTotal)}
            </div>
            <button type="button" onClick={() => setComments(true)} className="flex flex-col items-center gap-1 text-xs font-semibold" aria-label="Comentários">
              <MessageCircle className="size-[26px] -scale-x-100" strokeWidth={1.8} aria-hidden />
              {formatCount(post.commentCount ?? 0)}
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`${location.origin}/reels#${post.id}`)
                toast.success('Link copiado!')
              }}
              aria-label="Partilhar"
            >
              <Send className="size-6" strokeWidth={1.8} aria-hidden />
            </button>
            <button type="button" onClick={social.save} aria-label="Guardar">
              <Bookmark className={cn('size-6', social.saved && 'fill-background')} strokeWidth={1.8} aria-hidden />
            </button>
          </div>
        </div>
      </div>
      <CommentsSheet post={post} author={author} open={comments} onClose={() => setComments(false)} />
    </section>
  )
}
