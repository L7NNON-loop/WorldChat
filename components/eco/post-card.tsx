'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  Bookmark,
  Coins,
  Copy,
  Eye,
  Flag,
  Heart,
  MapPin,
  Maximize2,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Play,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { limitToLast } from '@/lib/query'
import { deleteComment, deletePost, recordView, setReaction, toggleSave } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import {
  POST_REWARD_MT,
  REACTIONS,
  activeAd,
  appleEmojiUrl,
  formatCount,
  formatDate,
  postEarnings,
  postKind,
  rewardProgress,
  safeMediaFilter,
  timeAgo,
  totalViews,
  viewsToNextReward,
} from '@/lib/constants'
import { extractGroupLinkIds } from '@/lib/group-link'
import { useList, useRtdb, useUser } from '@/lib/hooks'
import { announceVideoPlayback, onOtherVideoPlayback } from '@/lib/video-playback'
import type { Comment, Post, UserProfile } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from './avatar'
import { BalancePostSurface } from './balance-card'
import { StatsPostSurface } from './stats-card'
import { CommentComposer } from './comment-composer'
import { CommentRow } from './comment-item'
import { FollowPill } from './follow-button'
import { GroupInviteCard } from './group-invite'
import { Modal } from './modal'
import { MusicNote } from './music-chip'
import { PostActionsSheet, usePressMenu, type PostActionMode } from './post-actions'
import { ReportModal } from './report-modal'
import { TextPostSurface, textSizeClass } from './text-post'

export function Caption({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\s+)/).map((w, i) => {
        if (w.startsWith('#') && w.length > 1) {
          return (
            <Link key={i} href={`/explorar?q=${encodeURIComponent(w.slice(1))}`} className="font-medium text-primary">
              {w}
            </Link>
          )
        }
        const mention = w.match(/^@([a-z0-9._]{3,24})([^a-z0-9._]*)$/i)
        if (mention) {
          return (
            <span key={i}>
              <Link href={`/u/${mention[1].toLowerCase()}`} className="font-medium text-primary">
                @{mention[1]}
              </Link>
              {mention[2]}
            </span>
          )
        }
        return w
      })}
    </>
  )
}

export function usePostSocial(post: Post) {
  const { user } = useAuth()
  const { data: likes } = useRtdb<Record<string, string>>(`likes/${post.id}`)
  const { data: saved } = useRtdb<number>(user ? `saves/${user.uid}/${post.id}` : null)
  const [pending, setPending] = useState<{ value: string | null } | null>(null)
  const serverMine = (user && likes?.[user.uid]) || null

  useEffect(() => {
    if (!pending) return
    if ((serverMine || null) === pending.value) setPending(null)
  }, [pending, serverMine])

  useEffect(() => {
    if (!pending) return
    const timer = setTimeout(() => setPending(null), 6000)
    return () => clearTimeout(timer)
  }, [pending])

  const mine = pending ? pending.value : serverMine
  const merged: Record<string, string> = { ...(likes ?? {}) }
  if (user && pending) {
    if (pending.value) merged[user.uid] = pending.value
    else delete merged[user.uid]
  }
  const counts: Record<string, number> = {}
  for (const v of Object.values(merged)) counts[v] = (counts[v] ?? 0) + 1
  const top = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => REACTIONS.find((r) => r.key === k))
    .filter(Boolean) as (typeof REACTIONS)[number][]
  const likeTotal = Object.keys(merged).length
  const react = (next: string | null) => {
    if (!user) return
    setPending({ value: next })
    setReaction(post.id, user.uid, serverMine, next).catch(() => {
      setPending(null)
      toast.error('Não foi possível registar a reação. Verifique a ligação e tente novamente.')
    })
  }
  const save = () =>
    user &&
    toggleSave(user.uid, post.id, Boolean(saved)).catch(() =>
      toast.error('Não foi possível guardar a publicação. Tente novamente.'),
    )
  return { mine, top, likeTotal, react, saved: Boolean(saved), save }
}

/** Tap/click opens the emoji reactions picker; selecting the active emoji removes it. */
export function ReactionButton({
  mine,
  onReact,
  dark,
  align = 'start',
}: {
  mine: string | null
  onReact: (r: string | null) => void
  dark?: boolean
  align?: 'start' | 'end'
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const current = REACTIONS.find((r) => r.key === mine)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={wrapRef} className="relative">
      {open && (
        <div
          className={cn(
            'absolute bottom-full z-30 mb-2 flex w-max items-center gap-0.5 rounded-full border p-1.5 shadow-xl',
            align === 'end' ? 'right-0' : 'left-0',
            dark ? 'border-background/20 bg-foreground/95' : 'border-border bg-card',
          )}
          role="menu"
          aria-label="Escolher reação"
        >
          {REACTIONS.map((r, i) => (
            <button
              key={r.key}
              type="button"
              role="menuitemradio"
              aria-checked={mine === r.key}
              onClick={() => {
                onReact(mine === r.key ? null : r.key)
                setOpen(false)
              }}
              className={cn(
                'animate-reaction-in rounded-full p-1 transition hover:-translate-y-1 hover:scale-125',
                mine === r.key && 'bg-primary/15 ring-2 ring-primary',
              )}
              style={{ animationDelay: `${i * 30}ms` }}
              aria-label={r.label}
              title={r.label}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={appleEmojiUrl(r.code)} alt="" className="size-7" />
            </button>
          ))}
          {mine && (
            <button
              type="button"
              onClick={() => {
                onReact(null)
                setOpen(false)
              }}
              className={cn(
                'ml-0.5 flex size-7 items-center justify-center rounded-full transition',
                dark ? 'text-background/70 hover:bg-background/15 hover:text-background' : 'text-muted-foreground hover:bg-muted hover:text-destructive',
              )}
              aria-label="Retirar reação"
              title="Retirar reação"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex size-8 items-center justify-center transition active:scale-90"
        aria-label={mine ? `Reação: ${current?.label ?? 'Gosto'}. Toque para alterar` : 'Gostar (toque para escolher reação)'}
      >
        {current && current.key !== 'love' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={appleEmojiUrl(current.code)} alt="" className="size-7 animate-reaction-in" />
        ) : (
          <Heart className={cn('size-7', mine && 'animate-reaction-in fill-destructive text-destructive')} strokeWidth={1.7} />
        )}
      </button>
    </div>
  )
}

export function AdEmblem({ sponsor, location, className }: { sponsor: string; location?: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold leading-none text-foreground',
        className,
      )}
    >
      <Megaphone className="size-3.5 shrink-0 text-accent" aria-hidden />
      <span className="truncate">
        Patrocinado · <span className="font-bold">{sponsor}</span>
        {location ? <> · {location}</> : null}
      </span>
    </span>
  )
}

/** Shared author/meta header: username, compact follow pill, time, location and music credit. */
export function PostHeader({
  post,
  author,
  musicObserveRef,
  children,
  className,
}: {
  post: Post
  author: UserProfile | null
  /** Post container that pauses the music credit once it scrolls out of view. */
  musicObserveRef?: React.RefObject<HTMLElement | null>
  children?: React.ReactNode
  className?: string
}) {
  const profileHref = `/u/${author?.username ?? ''}`
  return (
    <header className={cn('flex items-start gap-2.5 px-3.5 pb-1 pt-3', className)}>
      <Link href={profileHref} className="shrink-0" aria-label={`Perfil de ${author?.username ?? 'autor'}`}>
        <Avatar user={author} size={38} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <Link href={profileHref} className="flex min-w-0 items-center text-[13.5px]">
            <UserName user={author} />
          </Link>
          <FollowPill target={author} />
          <time className="ml-auto shrink-0 text-[11px] text-muted-foreground" dateTime={new Date(post.createdAt).toISOString()}>
            {timeAgo(post.createdAt)}
          </time>
          {children}
        </div>
        {(post.location || post.music) && (
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            {post.location && (
              <span className="flex min-w-0 max-w-full items-center gap-1 text-[11px] leading-none text-muted-foreground">
                <MapPin className="size-3 shrink-0 text-primary" aria-hidden />
                <span className="truncate">
                  <span className="font-semibold text-foreground/85">{author?.username ?? 'Alguém'}</span> está em{' '}
                  <span className="font-semibold text-foreground/85">{post.location}</span>
                </span>
              </span>
            )}
            {post.music && <MusicNote music={post.music} observeRef={musicObserveRef} />}
          </div>
        )}
      </div>
    </header>
  )
}

export function PostCard({
  post,
  hideHeader = false,
  className,
}: {
  post: Post
  /** Used inside a suggested-post wrapper that renders its own header. */
  hideHeader?: boolean
  className?: string
}) {
  const { user } = useAuth()
  const { user: author } = useUser(post.uid)
  const social = usePostSocial(post)
  const [burst, setBurst] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [muted, setMuted] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [near, setNear] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [pressMode, setPressMode] = useState<PostActionMode | null>(null)
  const imagePress = usePressMenu(() =>
    setPressMode(
      postKind(post) === 'text' || postKind(post) === 'balance' || postKind(post) === 'stats' ? 'caption' : 'image',
    ),
  )
  const captionPress = usePressMenu(() => setPressMode('caption'))
  const articleRef = useRef<HTMLElement>(null)
  const mediaRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const views = totalViews(post)
  const earned = postEarnings(post)
  const isMine = user?.uid === post.uid
  const kind = postKind(post)
  const ad = activeAd(post)
  const profileHref = `/u/${author?.username ?? ''}`
  const postHref = `/p/${post.id}`
  const mediaFilter = safeMediaFilter(post.mediaFilter)
  const caption = post.caption ?? ''
  const longCaption = caption.length > 140
  const linkIds = extractGroupLinkIds(caption)

  useEffect(() => {
    const el = mediaRef.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true)
        if (entry.isIntersecting && entry.intersectionRatio > 0.6 && user) recordView(post.id, user.uid)
        // Leaving the post for another one stops the video instead of letting it play off-screen.
        if (!entry.isIntersecting || entry.intersectionRatio < 0.35) {
          const video = videoRef.current
          if (video && !video.paused) video.pause()
        }
      },
      { threshold: [0, 0.35, 0.6], rootMargin: '240px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [post.id, user])

  // Feed videos never autoplay: the person presses play, and only one inline video plays at once.
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const stop = onOtherVideoPlayback(post.id, () => {
      if (!video.paused) video.pause()
    })
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && !video.paused) video.pause()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
      video.pause()
    }
  }, [post.id])

  function togglePlayback() {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      void video.play().catch(() => {})
    } else {
      video.pause()
    }
  }

  function doubleTap() {
    setBurst(Date.now())
    if (!social.mine) social.react('love')
  }

  function copyLink() {
    navigator.clipboard?.writeText(`${location.origin}${postHref}`)
    toast.success('Link copiado!')
    setMenuOpen(false)
  }

  const heartBurst = burst > 0 && (
    <Heart
      key={burst}
      className="pointer-events-none absolute left-1/2 top-1/2 z-10 size-24 -translate-x-1/2 -translate-y-1/2 animate-pop-heart fill-background text-background drop-shadow-xl"
    />
  )

  return (
    <article
      ref={articleRef}
      className={cn(
        'feed-item no-select overflow-hidden bg-card',
        !hideHeader && 'rounded-2xl border border-border/80 shadow-[0_1px_3px_rgba(11,26,26,0.05)]',
        className,
      )}
    >
      {!hideHeader && (
        <PostHeader post={post} author={author} musicObserveRef={articleRef}>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="-mr-1 shrink-0 rounded-full p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Opções da publicação"
          >
            <MoreHorizontal className="size-4" />
          </button>
        </PostHeader>
      )}

      {ad && (
        <div className="px-3.5 pb-2 pt-1">
          <AdEmblem sponsor={ad.sponsor} location={ad.location} />
        </div>
      )}

      <div
        ref={mediaRef}
        className={cn(
          'relative w-full touch-manipulation overflow-hidden',
          kind === 'balance' || kind === 'stats' ? 'bg-card p-3' : 'bg-muted',
        )}
        onDoubleClick={doubleTap}
        {...imagePress}
      >
        {kind === 'balance' ? (
          <BalancePostSurface post={post} className="min-h-[176px] w-full" />
        ) : kind === 'stats' ? (
          <StatsPostSurface post={post} className="min-h-[176px] w-full" />
        ) : kind === 'text' ? (
          <TextPostSurface
            post={post}
            className="min-h-[84px] px-4 pb-5 pt-9"
            textClassName={textSizeClass(post.textStyle?.size)}
          />
        ) : kind === 'video' ? (
          <>
            <video
              ref={videoRef}
              {...(near ? { src: post.mediaUrl } : {})}
              className="aspect-[4/3] w-full cursor-pointer bg-black object-contain"
              style={mediaFilter ? { filter: mediaFilter } : undefined}
              loop
              muted={muted}
              playsInline
              preload="metadata"
              onClick={togglePlayback}
              onPlay={() => {
                setPlaying(true)
                announceVideoPlayback(post.id)
              }}
              onPause={() => setPlaying(false)}
            />
            {!playing && (
              <button
                type="button"
                onClick={togglePlayback}
                className="absolute inset-0 z-[1] flex items-center justify-center bg-black/20 transition hover:bg-black/30"
                aria-label="Reproduzir vídeo"
              >
                <span className="flex size-16 items-center justify-center rounded-full bg-white/95 text-black shadow-xl transition active:scale-95">
                  <Play className="size-7 translate-x-0.5 fill-current" aria-hidden />
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="absolute bottom-3 right-3 z-10 rounded-full bg-foreground/75 p-2 text-background transition hover:bg-foreground/90"
              aria-label={muted ? 'Ativar som' : 'Silenciar'}
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
          </>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={post.mediaUrl}
            alt={post.caption || `Publicação de ${author?.username ?? ''}`}
            className="aspect-[4/3] w-full object-cover"
            style={mediaFilter ? { filter: mediaFilter } : undefined}
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        )}
        {heartBurst}
        {earned > 0 && (
          <span className="absolute left-3 top-3 z-10 flex items-center gap-1 rounded-full bg-reward px-2.5 py-1 text-[11px] font-extrabold text-reward-foreground shadow-md">
            <Coins className="size-3.5" aria-hidden /> +{earned} MT
          </span>
        )}
        <Link
          href={postHref}
          className="absolute right-3 top-3 z-10 flex size-8 items-center justify-center rounded-full bg-foreground/70 text-background transition hover:bg-foreground/90"
          aria-label="Abrir publicação"
        >
          <Maximize2 className="size-4" />
        </Link>
      </div>

      <div className="flex flex-col gap-2 px-3.5 pb-3.5 pt-2.5">
        <div className="flex items-center gap-1.5">
          <div className="flex h-9 items-center rounded-full bg-muted/70 pl-0.5 pr-3">
            <ReactionButton mine={social.mine} onReact={social.react} />
            <span className="text-xs font-bold tabular-nums text-foreground/80">
              {social.likeTotal > 0 ? formatCount(social.likeTotal) : 'Gosto'}
            </span>
          </div>
          <Link
            href={`${postHref}#comentarios`}
            aria-label={`${post.commentCount ?? 0} comentários`}
            className="flex h-9 items-center gap-1.5 rounded-full bg-muted/70 px-2.5 text-xs font-bold tabular-nums text-foreground/80 transition hover:bg-muted"
          >
            <MessageCircle className="size-[19px] -scale-x-100" strokeWidth={1.9} />
            {formatCount(post.commentCount ?? 0)}
          </Link>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(`${location.origin}${postHref}`)
              toast.success('Link copiado!')
            }}
            aria-label="Partilhar"
            className="flex size-9 items-center justify-center rounded-full bg-muted/70 text-foreground/80 transition hover:bg-muted active:scale-95"
          >
            <Send className="size-[18px]" strokeWidth={1.9} />
          </button>
          <button
            type="button"
            onClick={social.save}
            aria-label={social.saved ? 'Remover dos guardados' : 'Guardar'}
            className={cn(
              'ml-auto flex size-9 items-center justify-center rounded-full transition active:scale-95',
              social.saved ? 'bg-primary/10 text-primary' : 'bg-muted/70 text-foreground/80 hover:bg-muted',
            )}
          >
            <Bookmark className={cn('size-[18px]', social.saved && 'fill-current')} strokeWidth={1.9} />
          </button>
        </div>

        {social.likeTotal > 0 && (
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
            <span className="flex -space-x-1">
              {social.top.map((r) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={r.key} src={appleEmojiUrl(r.code)} alt={r.label} className="size-4 rounded-full ring-2 ring-card" />
              ))}
            </span>
            {formatCount(social.likeTotal)} {social.likeTotal === 1 ? 'reação' : 'reações'}
          </p>
        )}

        {caption && kind !== 'text' && (
          <p {...captionPress} className="whitespace-pre-line break-words text-[13.5px] leading-relaxed">
            <Link href={profileHref} className="mr-1.5 font-semibold">
              {author?.username}
            </Link>
            {longCaption && !expanded ? (
              <>
                <Caption text={`${caption.slice(0, 140).trimEnd()}…`} />{' '}
                <button type="button" onClick={() => setExpanded(true)} className="font-medium text-muted-foreground hover:text-foreground">
                  mais
                </button>
              </>
            ) : (
              <Caption text={caption} />
            )}
          </p>
        )}

        {linkIds.map((gid) => (
          <GroupInviteCard key={gid} groupId={gid} className="mt-0.5" />
        ))}

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted-foreground">
          <time dateTime={new Date(post.createdAt).toISOString()}>{formatDate(post.createdAt)}</time>
          <span aria-hidden>·</span>
          <Link href={`${postHref}#comentarios`} className="font-medium transition hover:text-foreground">
            {(post.commentCount ?? 0) === 0
              ? 'Seja o primeiro a comentar'
              : (post.commentCount ?? 0) === 1
                ? 'Ver 1 comentário'
                : `Ver todos os ${post.commentCount} comentários`}
          </Link>
        </div>

        <div className="mt-0.5 flex flex-col gap-1.5 rounded-xl bg-muted/50 px-2.5 py-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="flex min-w-0 items-center gap-1 font-medium text-muted-foreground">
              <Eye className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{formatCount(views)} visualizações</span>
            </span>
            {earned > 0 ? (
              <span className="shrink-0 whitespace-nowrap rounded-full bg-reward px-1.5 py-0.5 text-[10.5px] font-extrabold leading-none text-reward-foreground">
                +{earned} MT
              </span>
            ) : (
              <span className="shrink-0 whitespace-nowrap font-bold text-foreground/80">
                {viewsToNextReward(views)} vistas para +{POST_REWARD_MT} MT
              </span>
            )}
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-border/70" aria-hidden>
            <div
              className="h-full rounded-full bg-reward transition-all"
              style={{ width: `${rewardProgress(views)}%` }}
            />
          </div>
          {earned > 0 && (
            <p className="text-[10.5px] font-medium leading-none text-muted-foreground">
              Próximo prémio: {viewsToNextReward(views)} vistas para +{POST_REWARD_MT} MT
            </p>
          )}
        </div>
      </div>

      <Modal open={menuOpen} onClose={() => setMenuOpen(false)} title="Opções da publicação">
        <div className="flex flex-col p-2">
          <button
            type="button"
            onClick={copyLink}
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition hover:bg-muted"
          >
            <Copy className="size-5" /> Copiar link
          </button>
          {isMine ? (
            <>
              <Link
                href={`/anuncios?post=${post.id}`}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition hover:bg-muted"
              >
                <Megaphone className="size-5 text-primary" /> {ad ? 'Gerir destaque' : 'Turbinar publicação'}
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await deletePost(post.id)
                  setMenuOpen(false)
                  toast.success('Publicação eliminada.')
                }}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-destructive transition hover:bg-destructive/10"
              >
                <Trash2 className="size-5" /> Eliminar publicação
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false)
                setReportOpen(true)
              }}
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition hover:bg-muted"
            >
              <Flag className="size-5" /> Denunciar publicação
            </button>
          )}
        </div>
      </Modal>

      <PostActionsSheet
        post={post}
        authorUsername={author?.username}
        authorName={author?.name}
        mode={pressMode ?? 'image'}
        open={pressMode !== null}
        onClose={() => setPressMode(null)}
      />

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Denunciar publicação"
        targetType="post"
        targetId={post.id}
        targetUid={post.uid}
      />
    </article>
  )
}

export function CommentsSheet({ post, author, open, onClose }: { post: Post; author: UserProfile | null; open: boolean; onClose: () => void }) {
  const { user, isAdmin } = useAuth()
  const { list } = useList<Comment>(open ? `comments/${post.id}` : null, [limitToLast(100)])
  const [replyTo, setReplyTo] = useState<{ comment: Comment; author: UserProfile | null } | null>(null)
  const sorted = [...list].sort((a, b) => a.createdAt - b.createdAt)
  const count = post.commentCount ?? sorted.length

  return (
    <Modal open={open} onClose={onClose} title={count > 0 ? `Comentários (${count})` : 'Comentários'} className="sm:max-w-md">
      <div className="flex h-[70dvh] flex-col">
        <ul className="flex flex-1 flex-col gap-2 overflow-y-auto bg-muted/25 px-3 py-3.5">
          {post.caption && (
            <li className="flex gap-2.5 border-b pb-3.5">
              <Link href={`/u/${author?.username ?? ''}`} className="shrink-0">
                <Avatar user={author} size={32} />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Link href={`/u/${author?.username ?? ''}`}>
                    <UserName user={author} className="text-[13px]" />
                  </Link>
                  <span className="text-[11px] text-muted-foreground">Autor</span>
                </div>
                <p className="whitespace-pre-line break-words text-[13px] leading-relaxed">
                  <Caption text={post.caption} />
                </p>
              </div>
            </li>
          )}
          {sorted.length === 0 && (
            <li className="py-10 text-center text-sm text-muted-foreground">Ainda sem comentários. Seja o primeiro!</li>
          )}
          {sorted.map((c) => (
            <CommentRow
              key={c.id}
              comment={c}
              postId={post.id}
              canDelete={c.uid === user?.uid || post.uid === user?.uid || isAdmin}
              onDelete={() => deleteComment(post.id, c.id).catch(() => toast.error('Não foi possível eliminar.'))}
              onReply={(comment, replyAuthor) => setReplyTo({ comment, author: replyAuthor })}
            />
          ))}
        </ul>
        <div className="border-t px-3 pb-3 pt-2">
          <CommentComposer
            postId={post.id}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            compact
          />
        </div>
      </div>
    </Modal>
  )
}
