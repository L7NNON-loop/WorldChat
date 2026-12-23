'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Bookmark, Clapperboard, Eye, Heart, MessageCircle, Send, Volume2, VolumeX } from 'lucide-react'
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
  const reels = posts.filter((p) => postKind(p) === 'video')
  const [muted, setMuted] = useState(true)

  useEffect(() => {
    const target = window.location.hash.slice(1)
    if (!target || loading) return
    const t = setTimeout(() => document.getElementById(target)?.scrollIntoView({ block: 'start' }), 120)
    return () => clearTimeout(t)
  }, [loading, reels.length])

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
      <p className="pointer-events-none absolute left-1/2 top-3 z-30 -translate-x-1/2 rounded-full border border-background/15 bg-foreground/55 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-background backdrop-blur">
        Reels · Vídeos curtos
      </p>
      <div className="no-scrollbar h-[calc(100dvh-3.5rem)] snap-y snap-mandatory overflow-y-scroll bg-foreground md:h-dvh">
        {reels.map((r) => (
          <Reel key={r.id} post={r} muted={muted} onToggleMute={() => setMuted((m) => !m)} />
        ))}
      </div>
    </div>
  )
}

function Reel({ post, muted, onToggleMute }: { post: Post; muted: boolean; onToggleMute: () => void }) {
  const { user } = useAuth()
  const { user: author } = useUser(post.uid)
  const social = usePostSocial(post)
  const ad = activeAd(post)
  const ref = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [comments, setComments] = useState(false)
  const [burst, setBurst] = useState(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          video.current?.play().catch(() => {})
          if (user) recordView(post.id, user.uid)
        } else video.current?.pause()
      },
      { threshold: 0.7 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [post.id, user])

  return (
    <section id={post.id} ref={ref} className="relative flex h-full snap-start snap-always items-center justify-center text-background">
      <div className="relative h-full w-full max-w-[420px] overflow-hidden md:my-4 md:h-[calc(100%-2rem)] md:rounded-xl">
        <video
          ref={video}
          src={post.mediaUrl ?? ''}
          className="size-full object-cover"
          style={safeMediaFilter(post.mediaFilter) ? { filter: safeMediaFilter(post.mediaFilter) } : undefined}
          loop
          muted={muted}
          playsInline
          onClick={() => (video.current?.paused ? video.current.play() : video.current?.pause())}
          onDoubleClick={() => {
            setBurst(Date.now())
            if (!social.mine) social.react('love')
          }}
        />
        {burst > 0 && <Heart key={burst} className="pointer-events-none absolute left-1/2 top-1/2 size-28 -translate-x-1/2 -translate-y-1/2 animate-pop-heart fill-background" />}
        <button onClick={onToggleMute} className="absolute right-3 top-3 rounded-full bg-foreground/50 p-2" aria-label={muted ? 'Ativar som' : 'Silenciar'}>
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
        {ad && (
          <div className="absolute left-3 top-3 z-10 max-w-[70%]">
            <AdEmblem sponsor={ad.sponsor} location={ad.location} className="border-background/30 bg-foreground/55 text-background" />
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-foreground/80 to-transparent" />

        <div className="absolute bottom-5 left-4 right-16 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Link href={`/u/${author?.username ?? ''}`} className="flex items-center gap-2">
              <Avatar user={author} size={32} />
              <UserName user={author} className="text-sm" />
            </Link>
            <FollowPill target={author} className="border-background/50 bg-background/15 text-background hover:bg-background hover:text-foreground" />
          </div>
          {post.caption && <p className="line-clamp-2 text-sm leading-relaxed"><Caption text={post.caption} /></p>}
          <span className="flex items-center gap-1 text-xs opacity-80"><Eye className="size-3.5" /> {formatCount(totalViews(post))} visualizações</span>
        </div>

        <div className="absolute bottom-5 right-3 flex flex-col items-center gap-5">
          <div className="flex flex-col items-center gap-1 text-xs font-semibold">
            <ReactionButton mine={social.mine} onReact={social.react} dark align="end" />
            {formatCount(social.likeTotal)}
          </div>
          <button onClick={() => setComments(true)} className="flex flex-col items-center gap-1 text-xs font-semibold" aria-label="Comentários">
            <MessageCircle className="size-[26px] -scale-x-100" strokeWidth={1.8} />
            {formatCount(post.commentCount ?? 0)}
          </button>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(`${location.origin}/reels#${post.id}`)
              toast.success('Link copiado!')
            }}
            aria-label="Partilhar"
          >
            <Send className="size-6" strokeWidth={1.8} />
          </button>
          <button onClick={social.save} aria-label="Guardar">
            <Bookmark className={cn('size-6', social.saved && 'fill-background')} strokeWidth={1.8} />
          </button>
        </div>
      </div>
      <CommentsSheet post={post} author={author} open={comments} onClose={() => setComments(false)} />
    </section>
  )
}
