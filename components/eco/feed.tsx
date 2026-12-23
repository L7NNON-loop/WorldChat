'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Camera, Eye, Images, Megaphone, Play, Wallet, X } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { useBlockedUsers } from '@/lib/blocks'
import { ELIGIBLE_VIEWS, POST_REWARD_MT, WATCH_REWARD_MT, activeAd, formatCount, postKind, totalViews } from '@/lib/constants'
import { useAllUsers, usePosts, useRtdb } from '@/lib/hooks'
import { isUserOnline, usePresenceNow } from '@/lib/presence'
import type { Announcement, Post, UserProfile } from '@/lib/types'
import { Avatar, UserName } from './avatar'
import { useComposer } from './app-shell'
import { DevCredit } from './dev-credit'
import { FollowPill } from './follow-button'
import { LazyVideo } from './lazy-video'
import { EmptyState, Processing } from './modal'
import { PostCard } from './post-card'
import { StoriesBar } from './stories'

const SESSION_KEY = 'eco-dismissed-suggestions'

type Entry =
  | { kind: 'post'; post: Post }
  | { kind: 'suggested-post'; user: UserProfile; post: Post }
  | { kind: 'suggestions'; users: UserProfile[] }
  | { kind: 'videos'; posts: Post[] }

/** A suggested account's newest post, shown inline like a regular post with a suggestion header. */
function SuggestedPost({ user, post, onDismiss }: { user: UserProfile; post: Post; onDismiss: () => void }) {
  const now = usePresenceNow()
  return (
    <section
      className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[0_1px_3px_rgba(11,26,26,0.05)]"
      aria-label={`Publicação sugerida de ${user.username}`}
    >
      <header className="flex items-center gap-2.5 px-3.5 pb-1 pt-3">
        <Link href={`/u/${user.username}`} className="shrink-0" aria-label={`Perfil de ${user.username}`}>
          <Avatar user={user} size={34} online={isUserOnline(user, now)} />
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/u/${user.username}`} className="inline-flex max-w-full">
            <UserName user={user} className="text-[13.5px]" />
          </Link>
          <p className="truncate text-[11px] leading-tight text-muted-foreground">Sugestão para si</p>
        </div>
        <FollowPill target={user} className="h-8 rounded-lg px-3 text-[12px]" />
        <button
          type="button"
          onClick={onDismiss}
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
          aria-label={`Dispensar sugestão de ${user.username}`}
        >
          <X className="size-[18px]" />
        </button>
      </header>
      <PostCard post={post} hideHeader />
    </section>
  )
}

/** Horizontal strip of video posts ("Vídeos para si"), shown between feed posts. */
function VideosStrip({ posts }: { posts: Post[] }) {
  return (
    <section className="rounded-2xl border border-border/80 bg-card px-3.5 py-3.5" aria-labelledby="feed-videos-title">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 id="feed-videos-title" className="flex items-center gap-1.5 text-[12.5px] font-bold">
          <Play className="size-3.5 fill-current" aria-hidden /> Vídeos para si
        </h2>
        <Link href="/reels" className="text-[11.5px] font-semibold text-primary hover:underline">
          Ver todos
        </Link>
      </div>
      <ul className="no-scrollbar -mx-3.5 flex gap-2 overflow-x-auto px-3.5">
        {posts.map((p) => (
          <li key={p.id} className="w-[96px] shrink-0">
            <Link
              href={`/reels#${p.id}`}
              className="relative block aspect-[3/4] overflow-hidden rounded-xl bg-foreground focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`Ver vídeo${p.caption ? `: ${p.caption.slice(0, 50)}` : ''}`}
            >
              {postKind(p) === 'video' ? (
                <LazyVideo src={p.mediaUrl ?? ''} className="size-full object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.mediaUrl} alt="" className="size-full object-cover" loading="lazy" />
              )}
              <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-foreground/80 via-foreground/5 to-foreground/15" />
              <span className="absolute left-1.5 top-1.5 flex items-center gap-0.5 rounded-full bg-foreground/55 px-1.5 py-0.5 text-[9.5px] font-semibold text-background backdrop-blur">
                <Eye className="size-2.5" aria-hidden /> {formatCount(totalViews(p))}
              </span>
              <span className="absolute inset-x-1.5 bottom-1.5 line-clamp-2 text-[10px] font-semibold leading-snug text-background">
                {p.caption || 'Vídeo'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Compact tiles suggesting people to follow. */
function SuggestionsStrip({ users, onDismiss }: { users: UserProfile[]; onDismiss: (uid: string) => void }) {
  const now = usePresenceNow()
  return (
    <section className="rounded-2xl border border-border/80 bg-card px-3.5 py-3.5" aria-labelledby="feed-suggestions-title">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 id="feed-suggestions-title" className="text-[12.5px] font-bold">
          Sugestões para si
        </h2>
        <Link href="/amigos" className="text-[11.5px] font-semibold text-primary hover:underline">
          Ver mais
        </Link>
      </div>
      <ul className="no-scrollbar -mx-3.5 flex gap-2 overflow-x-auto px-3.5">
        {users.map((u) => (
          <li
            key={u.uid}
            className="relative flex w-[112px] shrink-0 flex-col items-center gap-1.5 rounded-xl border border-border/70 bg-background p-2 pb-2.5 pt-3 text-center"
          >
            <button
              type="button"
              onClick={() => onDismiss(u.uid)}
              className="absolute right-0.5 top-0.5 flex size-6 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
              aria-label={`Dispensar sugestão de ${u.username}`}
            >
              <X className="size-3.5" />
            </button>
            <Link href={`/u/${u.username}`} className="mt-1">
              <Avatar user={u} size={44} online={isUserOnline(u, now)} />
            </Link>
            <Link href={`/u/${u.username}`} className="w-full min-w-0">
              <UserName user={u} className="justify-center text-[12px]" />
              <p className="truncate text-[10.5px] leading-tight text-muted-foreground">
                {u.category || u.name || 'Novo na WorldChat'}
              </p>
            </Link>
            <FollowPill target={u} className="h-7 rounded-lg px-2.5 text-[11px]" />
          </li>
        ))}
      </ul>
    </section>
  )
}

function FeedComposer() {
  const { profile } = useAuth()
  const openComposer = useComposer()
  return (
    <div className="flex items-center gap-2.5 px-3.5 pb-1 pt-3">
      <Link href="/perfil" className="shrink-0" aria-label="O seu perfil">
        <Avatar user={profile} size={38} />
      </Link>
      <button
        type="button"
        onClick={() => openComposer('text')}
        className="h-10 min-w-0 flex-1 truncate rounded-full border bg-background px-4 text-left text-[13.5px] text-foreground/75 transition hover:bg-muted"
      >
        Em que estás a pensar?
      </button>
      <button
        type="button"
        onClick={() => openComposer('post')}
        className="flex size-10 shrink-0 items-center justify-center rounded-full text-foreground/70 transition hover:bg-muted hover:text-foreground active:scale-95"
        aria-label="Escolher da galeria para publicar"
      >
        <Images className="size-[22px]" strokeWidth={1.8} />
      </button>
      <Link
        href="/criar?tipo=saldo"
        className="flex size-10 shrink-0 items-center justify-center rounded-full text-foreground/70 transition hover:bg-muted hover:text-foreground active:scale-95"
        aria-label="Publicar o meu saldo"
        title="Publicar o meu saldo"
      >
        <Wallet className="size-[21px]" strokeWidth={1.8} />
      </Link>
    </div>
  )
}

export function Feed() {
  const { user, profile } = useAuth()
  const { posts, loading } = usePosts()
  const { users } = useAllUsers()
  const { data: following } = useRtdb<Record<string, number>>(user ? `following/${user.uid}` : null)
  const { data: announcement } = useRtdb<Announcement>('settings/announcement')
  const { hidden } = useBlockedUsers(user?.uid)
  const openComposer = useComposer()
  const now = usePresenceNow()
  const [dismissed, setDismissed] = useState<string[]>([])
  const [hideAnnouncement, setHideAnnouncement] = useState(false)

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY)
      if (saved) setDismissed(JSON.parse(saved))
    } catch {
      /* sessionStorage can be unavailable in private mode */
    }
  }, [])

  function dismiss(uid: string) {
    setDismissed((prev) => {
      if (prev.includes(uid)) return prev
      const next = [...prev, uid]
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }

  const ranked = useMemo(
    () =>
      [...posts].sort(
        (a, b) => Number(Boolean(activeAd(b))) - Number(Boolean(activeAd(a))) || b.createdAt - a.createdAt,
      ),
    [posts],
  )

  const entries = useMemo<Entry[]>(() => {
    // Authors already at the top of the feed are not suggested as new accounts.
    const topAuthors = new Set(ranked.slice(0, 3).map((p) => p.uid))
    const suggested = Object.values(users)
      .filter(
        (u) =>
          u.uid !== user?.uid &&
          Boolean(u.username) &&
          !topAuthors.has(u.uid) &&
          !following?.[u.uid] &&
          !hidden.has(u.uid) &&
          !dismissed.includes(u.uid),
      )
      .sort((a, b) => Number(isUserOnline(b, now)) - Number(isUserOnline(a, now)) || (a.username ?? '').localeCompare(b.username ?? ''))

    const withPosts = suggested
      .map((u) => ({ user: u, post: ranked.find((p) => p.uid === u.uid) }))
      .filter((x): x is { user: UserProfile; post: Post } => Boolean(x.post))
      .slice(0, 4)
    const withoutPosts = suggested.filter((u) => !ranked.some((p) => p.uid === u.uid)).slice(0, 6)
    const videos = ranked.filter((p) => postKind(p) === 'video').slice(0, 8)

    const out: Entry[] = []
    let suggestedIdx = 0
    let suggestedShown = 0
    let stripShown = false
    let videoStrips = 0

    ranked.forEach((post, i) => {
      out.push({ kind: 'post', post })
      const n = i + 1

      if (n === 1 || n === 5 || n === 10 || n === 17) {
        if (suggestedShown < 3 && suggestedIdx < withPosts.length) {
          const item = withPosts[suggestedIdx++]
          suggestedShown += 1
          out.push({ kind: 'suggested-post', user: item.user, post: item.post })
        } else if (!stripShown && withoutPosts.length > 0) {
          stripShown = true
          out.push({ kind: 'suggestions', users: withoutPosts })
        }
      }

      if (videos.length > 0 && (n === 2 || n === 9) && videoStrips < 2) {
        videoStrips += 1
        out.push({ kind: 'videos', posts: videos })
      }
    })

    if (suggestedShown === 0 && !stripShown && withoutPosts.length > 0) {
      out.push({ kind: 'suggestions', users: withoutPosts })
    }
    return out
  }, [ranked, users, user?.uid, following, dismissed, hidden, now])

  return (
    <div className="mx-auto flex max-w-5xl justify-center gap-14 md:px-6 md:pt-6">
      <div className="w-full max-w-[560px] pb-2">
        <header className="px-3.5 pt-2">
          <h1 className="sr-only font-display text-[28px] font-bold leading-tight md:not-sr-only">Início</h1>
          <p className="hidden text-sm leading-relaxed text-muted-foreground md:block">
            Publicações, histórias e sugestões escolhidas para si.
          </p>
        </header>

        <FeedComposer />

        <StoriesBar />

        {announcement?.text && !hideAnnouncement && (
          <div className="mx-3.5 mb-2 flex items-start gap-2.5 rounded-2xl border border-primary/25 bg-primary/[0.06] px-3.5 py-2.5 text-[13px] leading-relaxed">
            <Megaphone className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <p className="min-w-0 flex-1 whitespace-pre-line break-words">{announcement.text}</p>
            <button
              type="button"
              onClick={() => setHideAnnouncement(true)}
              className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
              aria-label="Dispensar aviso"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        <div className="mx-3.5 mb-3 mt-1 flex items-center gap-3" aria-hidden>
          <span className="h-px flex-1 bg-border" />
          <span className="size-1.5 rounded-full bg-primary/50" />
          <span className="h-px flex-1 bg-border" />
        </div>

        <section aria-label="Publicações" className="px-3.5">
          {loading ? (
            <div className="overflow-hidden rounded-2xl border border-border/80 bg-card">
              <Processing label="A carregar o feed..." />
            </div>
          ) : posts.length === 0 ? (
            <div className="flex flex-col gap-3">
              <div className="overflow-hidden rounded-2xl border border-border/80 bg-card">
                <EmptyState
                  icon={<Camera className="size-8" strokeWidth={1.5} />}
                  title="Partilhe a primeira foto"
                  text="Quando alguém publicar, as fotos e vídeos aparecem aqui."
                  action={
                    <button onClick={() => openComposer('post')} className="text-sm font-semibold text-primary">
                      Criar publicação
                    </button>
                  }
                />
              </div>
              {entries[0]?.kind === 'suggestions' && <SuggestionsStrip users={entries[0].users} onDismiss={dismiss} />}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {entries.map((entry, i) => {
                if (entry.kind === 'post') return <PostCard key={`p-${entry.post.id}`} post={entry.post} />
                if (entry.kind === 'suggested-post') {
                  return (
                    <SuggestedPost
                      key={`s-${entry.user.uid}-${entry.post.id}`}
                      user={entry.user}
                      post={entry.post}
                      onDismiss={() => dismiss(entry.user.uid)}
                    />
                  )
                }
                if (entry.kind === 'videos') return <VideosStrip key={`v-${i}`} posts={entry.posts} />
                return <SuggestionsStrip key={`ss-${i}`} users={entry.users} onDismiss={dismiss} />
              })}
            </div>
          )}
        </section>

        <DevCredit className="pb-5 pt-5 md:hidden" />
        <div className="hidden h-6 md:block" />
      </div>

      <aside className="sticky top-6 hidden h-fit w-80 shrink-0 flex-col gap-6 lg:flex">
        <Link href="/perfil" className="flex items-center gap-3">
          <Avatar user={profile} size={44} />
          <div className="min-w-0">
            <UserName user={profile} className="text-sm" />
            <p className="truncate text-sm text-muted-foreground">{profile?.name}</p>
          </div>
        </Link>

        <Link href="/carteira" className="flex items-center gap-3 rounded-2xl brand-gradient p-4 text-primary-foreground shadow-lg shadow-primary/20 transition hover:-translate-y-0.5">
          <span className="flex size-10 items-center justify-center rounded-xl bg-background/20">
            <Wallet className="size-5" />
          </span>
          <span className="text-sm leading-snug">
            <strong className="block">
              Ganhe {POST_REWARD_MT} MT a cada {ELIGIBLE_VIEWS} visualizações
            </strong>
            e +{WATCH_REWARD_MT} MT por cada reel que assistir até ao fim
          </span>
        </Link>

        <Link
          href="/anuncios"
          className="flex items-center gap-3 rounded-2xl border bg-card p-3.5 text-sm transition hover:bg-muted/50"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
            <Megaphone className="size-5" />
          </span>
          <span className="leading-snug">
            <strong className="block">Turbine as suas publicações</strong>
            <span className="text-xs text-muted-foreground">Anúncios a partir de $1 · aparece em destaque</span>
          </span>
        </Link>
        <div className="flex flex-col gap-2">
          <p className="text-xs leading-relaxed text-muted-foreground">
            <Link href="/termos" className="hover:underline">Termos</Link> · <Link href="/suporte" className="hover:underline">Suporte</Link> · © 2026 WorldChat
          </p>
          <DevCredit className="justify-start" />
        </div>
      </aside>
    </div>
  )
}
