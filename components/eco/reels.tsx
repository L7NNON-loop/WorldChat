'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Coins,
  Eye,
  Heart,
  MessageCircle,
  Play,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { claimWatchReward, recordView } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { activeAd, formatCount, postKind, safeMediaFilter, totalViews, WATCH_REWARD_MT } from '@/lib/constants'
import { usePosts, useUser } from '@/lib/hooks'
import type { Post } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from './avatar'
import { FollowPill } from './follow-button'
import { EmptyState, Processing } from './modal'
import { AdEmblem, Caption, CommentsSheet, ReactionButton, usePostSocial } from './post-card'

type RewardFlash = { id: number; amount: number }

export function ReelsView() {
  const { user } = useAuth()
  const { posts, loading } = usePosts()
  const reels = useMemo(() => posts.filter((p) => postKind(p) === 'video'), [posts])
  const [muted, setMuted] = useState(true)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [reward, setReward] = useState<RewardFlash | null>(null)
  const sectionRefs = useRef(new Map<string, HTMLElement>())
  const rewardTimer = useRef<number | null>(null)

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

  const showReward = useCallback((amount: number) => {
    if (amount <= 0) return
    if (rewardTimer.current) window.clearTimeout(rewardTimer.current)
    setReward({ id: Date.now(), amount })
    rewardTimer.current = window.setTimeout(() => setReward(null), 2400)
  }, [])

  useEffect(
    () => () => {
      if (rewardTimer.current) window.clearTimeout(rewardTimer.current)
    },
    [],
  )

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

  if (loading)
    return (
      <div className="on-stage flex h-dvh items-center justify-center bg-foreground">
        <Processing label="A carregar reels..." />
      </div>
    )
  if (!reels.length)
    return (
      <EmptyState
        icon={<Clapperboard className="size-8" strokeWidth={1.5} />}
        title="Ainda sem reels"
        text="Publique um vídeo para que apareça aqui como reel."
      />
    )

  const canEarn = Boolean(user) && posts.some((p) => postKind(p) === 'video' && p.uid !== user?.uid)

  return (
    <div className="on-stage relative bg-foreground">
      <h1 className="sr-only">Reels</h1>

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
            onReward={showReward}
            registerSection={registerSection}
          />
        ))}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-30 hidden justify-center px-4 md:flex">
        <span className="flex items-center gap-1.5 rounded-full border border-background/15 bg-foreground/60 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-background backdrop-blur">
          <Clapperboard className="size-3.5" aria-hidden /> Reels
        </span>
      </div>

      {reward && (
        <div
          key={reward.id}
          className="pointer-events-none absolute inset-x-0 top-[max(4rem,calc(env(safe-area-inset-top)+3.5rem))] z-40 flex justify-center px-4"
          role="status"
          aria-live="polite"
        >
          <span className="animate-reward-pop flex items-center gap-2 rounded-full bg-reward px-4 py-2 text-sm font-extrabold text-reward-foreground shadow-[0_16px_40px_-10px_rgba(250,204,21,0.75)]">
            <Coins className="size-4" aria-hidden />+{reward.amount} MT · Reel concluído
          </span>
        </div>
      )}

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

      {canEarn && (
        <p className="pointer-events-none absolute bottom-[max(0.9rem,env(safe-area-inset-bottom))] left-1/2 z-20 hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-reward/40 bg-foreground/70 px-3 py-1 text-[11px] font-semibold text-reward backdrop-blur md:flex">
          <Coins className="size-3.5" aria-hidden /> +{WATCH_REWARD_MT} MT por cada reel de outro criador assistido até ao fim
        </p>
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
  onReward,
  registerSection,
}: {
  post: Post
  active: boolean
  near: boolean
  muted: boolean
  onToggleMute: () => void
  onActivate: (id: string) => void
  onEnded: (id: string) => void
  onReward: (amount: number) => void
  registerSection: (id: string, el: HTMLElement | null) => void
}) {
  const { user } = useAuth()
  const { user: author } = useUser(post.uid)
  const social = usePostSocial(post)
  const ad = activeAd(post)
  const section = useRef<HTMLElement | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const viewed = useRef(false)
  const claimed = useRef(false)
  const lastTap = useRef(0)
  const tapTimer = useRef<number | null>(null)
  const [comments, setComments] = useState(false)
  const [burst, setBurst] = useState(0)
  const [paused, setPaused] = useState(false)
  const [progress, setProgress] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [claimedAmount, setClaimedAmount] = useState(0)
  const isOwn = Boolean(user && user.uid === post.uid)
  const eligible = Boolean(user) && !isOwn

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
      setElapsed(0)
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
    // Only reels from other creators pay: the database also refuses own posts and repeat claims.
    if (eligible && !claimed.current) {
      claimed.current = true
      void claimWatchReward(post.id)
        .then((amount) => {
          if (amount <= 0) return
          setClaimedAmount(amount)
          onReward(amount)
        })
        .catch(() => {
          claimed.current = false
        })
    }
    onEnded(post.id)
  }

  function handleTimeUpdate() {
    const el = video.current
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return
    setProgress(Math.min(100, Math.max(0, (el.currentTime / el.duration) * 100)))
    const seconds = Math.max(0, Math.floor(el.currentTime))
    setElapsed((current) => (current === seconds ? current : seconds))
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
      <div className="relative h-full w-full max-w-[420px] overflow-hidden bg-foreground/95 md:mb-10 md:mt-5 md:h-[calc(100%-3.75rem)] md:rounded-[28px] md:ring-1 md:ring-background/15">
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

        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 bg-background/20" aria-hidden>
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

        {/* Coin counter like a short-video reward badge: the gold ring fills as the reel plays. */}
        {active && eligible && (
          <div
            className="pointer-events-none absolute left-3 top-[max(0.85rem,env(safe-area-inset-top))] z-20 flex flex-col items-center gap-1.5"
            role="status"
            title={
              claimedAmount > 0
                ? `Ganhou ${claimedAmount} MT por este reel`
                : `${paused ? 'Em pausa' : 'A contar'} · 0:${String(elapsed).padStart(2, '0')} para ganhar ${WATCH_REWARD_MT} MT`
            }
            aria-label={
              claimedAmount > 0
                ? `Ganhou ${claimedAmount} MT por este reel`
                : `A contar para ganhar ${WATCH_REWARD_MT} MT ao concluir`
            }
          >
            <span className="relative block size-[52px] drop-shadow-[0_10px_18px_rgba(0,0,0,0.45)]">
              <svg viewBox="0 0 52 52" className="size-full -rotate-90" aria-hidden>
                <circle cx="26" cy="26" r="22" fill="none" strokeWidth="4" className="stroke-background/25" />
                <circle
                  cx="26"
                  cy="26"
                  r="22"
                  fill="none"
                  strokeWidth="4"
                  strokeLinecap="round"
                  className="stroke-reward transition-[stroke-dashoffset] duration-200 ease-linear"
                  strokeDasharray={2 * Math.PI * 22}
                  strokeDashoffset={2 * Math.PI * 22 * (1 - Math.min(100, Math.max(0, claimedAmount > 0 ? 100 : progress)) / 100)}
                />
              </svg>
              <span
                className={cn(
                  'absolute inset-[7px] flex items-center justify-center rounded-full bg-gradient-to-br from-reward via-reward to-warning text-reward-foreground shadow-inner ring-1 ring-reward-foreground/25',
                  claimedAmount > 0 && 'animate-reaction-in',
                )}
              >
                <Coins className="size-[21px]" strokeWidth={2.4} aria-hidden />
              </span>
              {paused && claimedAmount <= 0 && (
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-foreground/45">
                  <Play className="size-4 translate-x-px fill-background text-background" aria-hidden />
                </span>
              )}
            </span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[8.5px] font-extrabold leading-none tracking-tight shadow-sm ring-1 backdrop-blur transition',
                claimedAmount > 0
                  ? 'bg-reward text-reward-foreground ring-reward/50'
                  : 'bg-foreground/75 text-reward ring-background/20',
              )}
            >
              {claimedAmount > 0 ? `+${claimedAmount} MT` : `+${WATCH_REWARD_MT} MT`}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          className="absolute right-3 top-[max(0.85rem,env(safe-area-inset-top))] z-20 flex size-9 items-center justify-center rounded-full bg-foreground/50 text-background backdrop-blur transition hover:bg-foreground/70"
          aria-label={muted ? 'Ativar som' : 'Silenciar'}
          aria-pressed={!muted}
        >
          {muted ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
        </button>

        {ad && (
          <div className="absolute left-3 top-[max(4.4rem,calc(env(safe-area-inset-top)+3.5rem))] z-10 max-w-[70%]">
            <AdEmblem sponsor={ad.sponsor} location={ad.location} className="border-background/30 bg-foreground/55 text-background" />
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-foreground via-foreground/55 to-transparent" aria-hidden />

        <div className="absolute inset-x-0 bottom-4 z-10 flex items-end justify-between gap-3 px-3.5">
          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            <div className="flex items-center gap-2">
              <Link href={`/u/${author?.username ?? ''}`} className="flex items-center gap-2">
                <span className="rounded-full ring-2 ring-background/70">
                  <Avatar user={author} size={34} />
                </span>
                <span className="flex flex-col leading-tight">
                  <UserName user={author} className="text-sm" />
                  <span className="flex items-center gap-1 text-[10.5px] font-medium text-background/70">
                    {isOwn ? 'O teu reel' : 'Criador'}
                  </span>
                </span>
              </Link>
              <FollowPill
                target={author}
                className="ml-1 h-7 border-background/50 bg-background/15 px-2.5 text-[11px] text-background hover:bg-background hover:text-foreground"
              />
            </div>
            {post.caption && (
              <p className="line-clamp-2 text-[13px] leading-relaxed text-background/95">
                <Caption text={post.caption} />
              </p>
            )}
            <span className="flex items-center gap-1 text-[11px] font-medium text-background/75">
              <Eye className="size-3.5" aria-hidden /> {formatCount(totalViews(post))} visualizações
            </span>
          </div>

          <div className="flex shrink-0 flex-col items-center gap-3">
            <div className="flex flex-col items-center gap-1">
              <span className="flex size-11 items-center justify-center rounded-full bg-background/12 backdrop-blur">
                <ReactionButton mine={social.mine} onReact={social.react} dark align="end" />
              </span>
              <span className="text-[11px] font-bold tabular-nums">{formatCount(social.likeTotal)}</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={() => setComments(true)}
                className="flex size-11 items-center justify-center rounded-full bg-background/12 backdrop-blur transition hover:bg-background/20"
                aria-label="Comentários"
              >
                <MessageCircle className="size-[22px] -scale-x-100" strokeWidth={1.8} aria-hidden />
              </button>
              <span className="text-[11px] font-bold tabular-nums">{formatCount(post.commentCount ?? 0)}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`${location.origin}/reels#${post.id}`)
                toast.success('Link copiado!')
              }}
              aria-label="Partilhar"
              className="flex size-11 items-center justify-center rounded-full bg-background/12 backdrop-blur transition hover:bg-background/20"
            >
              <Send className="size-[21px]" strokeWidth={1.8} aria-hidden />
            </button>
            <button
              type="button"
              onClick={social.save}
              aria-label={social.saved ? 'Remover dos guardados' : 'Guardar'}
              className="flex size-11 items-center justify-center rounded-full bg-background/12 backdrop-blur transition hover:bg-background/20"
            >
              <Bookmark className={cn('size-[21px]', social.saved && 'fill-background')} strokeWidth={1.8} aria-hidden />
            </button>
          </div>
        </div>
      </div>
      <CommentsSheet post={post} author={author} open={comments} onClose={() => setComments(false)} />
    </section>
  )
}
