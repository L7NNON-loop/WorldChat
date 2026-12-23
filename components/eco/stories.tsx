'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { limitToLast } from '@/lib/query'
import { ChevronLeft, ChevronRight, Music2, Plus, Volume2, VolumeX, X } from 'lucide-react'
import { markStoryViewed } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useBlockedUsers } from '@/lib/blocks'
import { useBackToClose } from '@/lib/back'
import { STORY_DURATION_MS, safeMediaFilter, timeAgo } from '@/lib/constants'
import { useAllUsers, useList, useNow, useRtdb } from '@/lib/hooks'
import { isUserOnline, usePresenceNow } from '@/lib/presence'
import type { Story, UserProfile } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from './avatar'
import { useComposer } from './app-shell'
import { stopActiveAudio } from './music-chip'

type Group = { user: UserProfile; stories: Story[] }

/** Round story avatar (Instagram style) with the progress ring around the photo. */
function StoryCircle({
  user,
  label,
  seen,
  mine,
  onClick,
}: {
  user: UserProfile
  label: string
  seen: boolean
  mine?: boolean
  onClick: () => void
}) {
  const now = usePresenceNow()
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-[74px] shrink-0 flex-col items-center gap-1.5 outline-none"
      aria-label={mine ? 'Ver a sua história' : `História de ${user.username}${isUserOnline(user, now) ? ' (ativo agora)' : ''}`}
    >
      <span className="rounded-full transition duration-200 group-active:scale-95 group-focus-visible:ring-2 group-focus-visible:ring-primary group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background">
        <Avatar user={user} size={60} ring seen={seen} online={isUserOnline(user, now)} />
      </span>
      <span
        className={cn(
          'w-full truncate text-center text-[11px] leading-tight',
          seen ? 'font-medium text-muted-foreground' : 'font-semibold text-foreground',
        )}
      >
        {label}
      </span>
    </button>
  )
}

export function StoriesBar() {
  const { user, profile } = useAuth()
  const { users } = useAllUsers()
  const { list } = useList<Story>('stories', [limitToLast(150)])
  const { data: following } = useRtdb<Record<string, number>>(user ? `following/${user.uid}` : null)
  const { hidden } = useBlockedUsers(user?.uid)
  const now = useNow()
  const pnow = usePresenceNow()
  const openComposer = useComposer()
  const [seen, setSeen] = useState<Record<string, boolean>>({})
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  useEffect(() => {
    setSeen(JSON.parse(localStorage.getItem('eco-seen-stories') ?? '{}'))
  }, [])

  const groups = useMemo<Group[]>(() => {
    const active = list.filter((s) => s.expiresAt > now)
    const by: Record<string, Story[]> = {}
    for (const s of active) (by[s.uid] ??= []).push(s)
    const out = Object.entries(by)
      .filter(([uid]) => users[uid]?.username && !hidden.has(uid))
      .map(([uid, stories]) => ({ user: users[uid], stories: stories.sort((a, b) => a.createdAt - b.createdAt) }))
    const weight = (g: Group) =>
      g.user.uid === user?.uid ? 0 : isUserOnline(g.user, pnow) ? 1 : following?.[g.user.uid] ? 2 : 3
    return out.sort((a, b) => weight(a) - weight(b) || b.stories.at(-1)!.createdAt - a.stories.at(-1)!.createdAt)
  }, [list, users, now, pnow, following, user?.uid, hidden])

  const isSeen = (g: Group) => g.stories.every((s) => seen[s.id])
  const mine = groups.find((g) => g.user.uid === user?.uid)
  const others = groups.filter((g) => g.user.uid !== user?.uid)

  const markSeen = useCallback(
    (id: string) => {
      setSeen((prev) => {
        const next = { ...prev, [id]: true }
        localStorage.setItem('eco-seen-stories', JSON.stringify(next))
        return next
      })
      if (user) markStoryViewed(id, user.uid)
    },
    [user],
  )

  return (
    <>
      <div
        className="no-scrollbar flex gap-3.5 overflow-x-auto px-3.5 pb-3 pt-4"
        role="list"
        aria-label="Histórias"
      >
        <div role="listitem" className="flex w-[74px] shrink-0 flex-col items-center gap-1.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => openComposer('story')}
              className="group block rounded-full outline-none transition active:scale-95 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              aria-label="Criar história"
            >
              {profile?.avatar ? (
                <span className="block rounded-full border-2 border-dashed border-primary/45 p-[3px]">
                  <Avatar user={profile} size={58} />
                </span>
              ) : (
                <span className="flex size-[68px] items-center justify-center rounded-full border-2 border-dashed border-primary/45 bg-muted/60 text-primary">
                  <Plus className="size-6" strokeWidth={2.2} />
                </span>
              )}
            </button>
            {profile?.avatar && (
              <span
                aria-hidden
                className="absolute bottom-0 right-0 flex size-[22px] items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-sm"
              >
                <Plus className="size-3.5" strokeWidth={3} />
              </span>
            )}
          </div>
          <span className="w-full truncate text-center text-[11px] font-semibold leading-tight">Criar história</span>
        </div>

        {mine && (
          <div role="listitem" className="shrink-0">
            <StoryCircle user={mine.user} label="A tua história" seen={isSeen(mine)} mine onClick={() => setOpenIndex(groups.indexOf(mine))} />
          </div>
        )}

        {others.map((g) => (
          <div role="listitem" key={g.user.uid} className="shrink-0">
            <StoryCircle user={g.user} label={g.user.username} seen={isSeen(g)} onClick={() => setOpenIndex(groups.indexOf(g))} />
          </div>
        ))}
      </div>
      {openIndex !== null && groups[openIndex] && (
        <StoryViewer groups={groups} start={openIndex} onClose={() => setOpenIndex(null)} onSeen={markSeen} />
      )}
    </>
  )
}

function StoryViewer({
  groups,
  start,
  onClose,
  onSeen,
}: {
  groups: Group[]
  start: number
  onClose: () => void
  onSeen: (id: string) => void
}) {
  const [gi, setGi] = useState(start)
  const [si, setSi] = useState(0)
  const [paused, setPaused] = useState(false)
  const [muted, setMuted] = useState(false)
  const [progress, setProgress] = useState(0)
  const audioRef = useRef<HTMLAudioElement>(null)
  const elapsedRef = useRef(0)
  const group = groups[gi]
  const story = group?.stories[si]
  const musicPreview = story?.music?.preview

  useBackToClose(true, onClose)

  const next = useCallback(() => {
    if (!group) return
    if (si < group.stories.length - 1) setSi(si + 1)
    else if (gi < groups.length - 1) {
      setGi(gi + 1)
      setSi(0)
    } else onClose()
  }, [gi, si, group, groups.length, onClose])

  const prev = useCallback(() => {
    if (!group) return
    if (si > 0) setSi(si - 1)
    else if (gi > 0) {
      setGi(gi - 1)
      setSi(groups[gi - 1].stories.length - 1)
    }
  }, [gi, si, group, groups])

  useEffect(() => {
    elapsedRef.current = 0
    setProgress(0)
    if (story) onSeen(story.id)
  }, [story?.id, onSeen])

  useEffect(() => {
    if (paused || !story) return
    const startedAt = performance.now() - elapsedRef.current
    let raf = 0
    const tick = (t: number) => {
      const elapsed = t - startedAt
      elapsedRef.current = elapsed
      const p = Math.min(1, elapsed / STORY_DURATION_MS)
      setProgress(p)
      if (p >= 1) next()
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [paused, story?.id, next])

  // A post preview still playing behind the viewer goes quiet while a story is open.
  useEffect(() => {
    stopActiveAudio()
  }, [])

  // The story soundtrack only plays while that story is open and unpaused.
  useEffect(() => {
    stopActiveAudio()
    const a = audioRef.current
    if (!a || !musicPreview) return
    if (paused) a.pause()
    else a.play().catch(() => {})
    return () => a.pause()
  }, [paused, story?.id, musicPreview])

  useEffect(() => {
    const onVisibility = () => {
      const a = audioRef.current
      if (!a || !musicPreview) return
      if (document.visibilityState === 'hidden') a.pause()
      else if (!paused) a.play().catch(() => {})
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [paused, musicPreview])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') next()
      if (e.key === 'ArrowLeft') prev()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [next, prev, onClose])

  if (!story) return null

  const filter = safeMediaFilter(story.mediaFilter)

  return createPortal(
    <div
      className="on-stage fixed inset-0 z-[60] flex items-center justify-center bg-foreground"
      role="dialog"
      aria-modal="true"
      aria-label={`História de ${group.user.username}`}
    >
      <button
        onClick={prev}
        className="absolute left-4 hidden rounded-full bg-background/20 p-2 text-background transition hover:bg-background/30 md:block"
        aria-label="Anterior"
      >
        <ChevronLeft className="size-6" />
      </button>
      <div
        className="relative h-full w-full overflow-hidden bg-foreground md:aspect-[9/16] md:h-[92dvh] md:w-auto md:max-w-md md:rounded-2xl"
        onPointerDown={() => setPaused(true)}
        onPointerUp={() => setPaused(false)}
        onPointerLeave={() => setPaused(false)}
      >
        {story.type === 'video' ? (
          <video
            key={story.id}
            src={story.mediaUrl}
            className="size-full object-cover"
            style={filter ? { filter } : undefined}
            autoPlay
            playsInline
            loop
            muted={muted || Boolean(story.music)}
          />
        ) : story.type === 'image' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={story.id}
            src={story.mediaUrl}
            alt={story.caption || 'História'}
            className="size-full select-none object-cover"
            style={filter ? { filter } : undefined}
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
          />
        ) : (
          <div key={story.id} className="relative size-full overflow-hidden bg-foreground">
            {story.music?.artwork && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={story.music.artwork}
                alt=""
                aria-hidden
                className="absolute inset-0 size-full scale-125 object-cover opacity-55 blur-2xl"
                draggable={false}
              />
            )}
            <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-foreground/35 via-foreground/55 to-foreground/95" />
            <div className="relative flex size-full flex-col items-center justify-center gap-6 px-8 pb-20 text-center text-background">
              <span
                className={cn(
                  'relative flex size-40 shrink-0 items-center justify-center overflow-hidden rounded-full bg-background/15 shadow-2xl ring-4 ring-background/25 sm:size-52',
                  !paused && 'animate-disc',
                )}
              >
                {story.music?.artwork ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={story.music.artwork} alt="" className="size-full object-cover" draggable={false} />
                ) : (
                  <Music2 className="size-16" strokeWidth={1.5} aria-hidden />
                )}
                <span aria-hidden className="absolute inset-0 rounded-full bg-gradient-to-br from-background/20 via-transparent to-foreground/30" />
                <span
                  aria-hidden
                  className="absolute left-1/2 top-1/2 flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-background/40 bg-foreground/70"
                >
                  <span className="size-2 rounded-full bg-background/70" />
                </span>
              </span>
              {story.music && (
                <span className="flex min-w-0 max-w-full flex-col gap-1">
                  <span className="block truncate text-balance font-display text-xl font-bold leading-tight">
                    {story.music.title}
                  </span>
                  <span className="block truncate text-sm text-background/70">{story.music.artist}</span>
                </span>
              )}
            </div>
          </div>
        )}
        {story.music && <audio key={`a-${story.id}`} ref={audioRef} src={story.music.preview} autoPlay loop muted={muted} />}

        <button className="absolute inset-y-0 left-0 z-[1] w-1/3" onClick={prev} aria-label="História anterior" />
        <button className="absolute inset-y-0 right-0 z-[1] w-1/3" onClick={next} aria-label="Próxima história" />

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-32 bg-gradient-to-b from-foreground/70 via-foreground/25 to-transparent" />
        <div className="absolute inset-x-0 top-0 z-10 flex flex-col gap-3 p-3">
          <div className="flex gap-1">
            {group.stories.map((s, i) => (
              <span key={s.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-background/40">
                <span
                  className="block h-full origin-left bg-background"
                  style={{ transform: `scaleX(${i < si ? 1 : i === si ? progress : 0})` }}
                />
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2 text-background">
            <Avatar user={group.user} size={32} />
            <UserName user={group.user} className="text-sm" />
            <span className="text-xs opacity-80">{timeAgo(story.createdAt)}</span>
            <div className="ml-auto flex items-center gap-1">
              {(story.music || story.type === 'video') && (
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setMuted((m) => !m)}
                  className="rounded-full bg-background/15 p-1.5 backdrop-blur transition hover:bg-background/25"
                  aria-label={muted ? 'Ativar som' : 'Silenciar'}
                >
                  {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
                </button>
              )}
              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onClose}
                className="rounded-full bg-background/15 p-1.5 backdrop-blur transition hover:bg-background/25"
                aria-label="Fechar"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col gap-3 bg-gradient-to-t from-foreground/90 via-foreground/45 to-transparent px-4 pb-5 pt-24 text-background">
          {story.music && story.type !== 'music' && (
            <div className="flex max-w-full items-center gap-2.5 self-start">
              <span
                className={cn(
                  'size-10 shrink-0 overflow-hidden rounded-full bg-background/20 ring-2 ring-background/30',
                  !paused && 'animate-disc',
                )}
              >
                {story.music.artwork ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={story.music.artwork} alt="" className="size-full object-cover" />
                ) : (
                  <span className="flex size-full items-center justify-center">
                    <Music2 className="size-4" />
                  </span>
                )}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold">{story.music.title}</span>
                <span className="block truncate text-[11px] text-background/75">{story.music.artist}</span>
              </span>
            </div>
          )}
          {story.caption && (
            <p className="whitespace-pre-line break-words text-pretty text-[15px] font-medium leading-relaxed">
              {story.caption}
            </p>
          )}
        </div>
      </div>
      <button
        onClick={next}
        className="absolute right-4 hidden rounded-full bg-background/20 p-2 text-background transition hover:bg-background/30 md:block"
        aria-label="Seguinte"
      >
        <ChevronRight className="size-6" />
      </button>
    </div>,
    document.body,
  )
}
