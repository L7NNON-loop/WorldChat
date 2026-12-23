'use client'

import Link from 'next/link'
import { ImageIcon, Loader2, Lock, Video } from 'lucide-react'
import { formatCount, formatMT, postKind, safeMediaFilter, totalViews } from '@/lib/constants'
import { useRtdb, useUser } from '@/lib/hooks'
import { isPostId } from '@/lib/post-link'
import type { Post } from '@/lib/types'
import { cn } from '@/lib/utils'
import { BalancePostSurface } from './balance-card'
import { StatsPostSurface } from './stats-card'
import { TextPostSurface } from './text-post'

type Variant = 'card' | 'mine' | 'theirs'

function previewLine(post: Post): string {
  const caption = post.caption?.trim()
  const kind = postKind(post)
  if (kind === 'balance') return caption || `Saldo publicado: ${formatMT(post.balance?.amount ?? 0)}`
  if (kind === 'stats') return caption || 'Estatísticas publicadas'
  if (kind === 'text') return caption || 'Publicação de texto'
  if (caption) return caption
  return kind === 'video' ? 'Vídeo partilhado' : 'Foto partilhada'
}

/**
 * In-chat preview for a shared publication link (/p/<id>). Loads the post in
 * realtime so the card stays in sync and opens the full publication on tap.
 */
export function PostPreviewCard({
  postId,
  variant = 'card',
  className,
}: {
  postId: string
  variant?: Variant
  className?: string
}) {
  const valid = isPostId(postId)
  const { data: post, loading } = useRtdb<Post>(valid ? `posts/${postId}` : null)
  const { user: author } = useUser(post?.uid)

  // `.on-stage` pins the light palette so the card stays white-on-purple inside own bubbles in both themes.
  const tone =
    variant === 'mine'
      ? 'on-stage border-background/25 bg-background/15 text-background'
      : variant === 'theirs'
        ? 'border-border bg-background text-foreground'
        : 'border-border bg-card text-card-foreground shadow-sm'

  if (!valid || (!loading && !post)) {
    return (
      <div className={cn('flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-xs', tone, className)}>
        <Lock className="size-4 shrink-0 opacity-70" aria-hidden />
        <span>Esta publicação já não está disponível.</span>
      </div>
    )
  }

  if (!post) {
    return (
      <div className={cn('flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-xs', tone, className)}>
        <Loader2 className="size-4 shrink-0 animate-spin opacity-70" aria-hidden />
        <span>A carregar publicação…</span>
      </div>
    )
  }

  const kind = postKind(post)
  const filter = safeMediaFilter(post.mediaFilter)
  const muted = variant === 'mine' ? 'text-background/75' : 'text-muted-foreground'
  const captionTone = variant === 'mine' ? 'text-background/90' : 'text-muted-foreground'

  return (
    <Link
      href={`/p/${post.id}`}
      className={cn(
        'flex w-full min-w-[220px] max-w-[300px] items-stretch gap-2.5 rounded-2xl border p-2 text-left transition hover:brightness-[0.98] active:scale-[0.99]',
        tone,
        className,
      )}
      aria-label={`Abrir publicação de ${author?.username ?? 'autor'}: ${previewLine(post).slice(0, 60)}`}
    >
      <span className="relative block size-[68px] shrink-0 overflow-hidden rounded-xl bg-muted">
        {kind === 'balance' ? (
          <BalancePostSurface post={post} compact className="size-full rounded-none" />
        ) : kind === 'stats' ? (
          <StatsPostSurface post={post} compact className="size-full rounded-none" />
        ) : kind === 'text' ? (
          <TextPostSurface
            post={post}
            className="size-full"
            textClassName="line-clamp-4 text-[9px] leading-snug"
            showQuote={false}
          />
        ) : kind === 'video' ? (
          <>
            <video
              src={`${post.mediaUrl}#t=0.1`}
              className="size-full object-cover"
              style={filter ? { filter } : undefined}
              muted
              playsInline
              preload="metadata"
            />
            <Video className="absolute right-1.5 top-1.5 size-3.5 text-background drop-shadow" aria-hidden />
          </>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={post.mediaUrl}
            alt=""
            className="size-full object-cover"
            style={filter ? { filter } : undefined}
            loading="lazy"
            decoding="async"
          />
        )}
      </span>

      <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
        <span className={cn('flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider', muted)}>
          <ImageIcon className="size-3 shrink-0" aria-hidden /> Publicação
        </span>
        <span className="truncate text-[12.5px] font-semibold leading-tight">
          {author?.username ? `@${author.username}` : 'WorldChat'}
        </span>
        <span className={cn('line-clamp-2 text-[11.5px] leading-snug', captionTone)}>
          {previewLine(post)}
        </span>
        <span className={cn('mt-0.5 truncate text-[10px] font-medium', muted)}>
          {formatCount(totalViews(post))} visualizações · Ver publicação
        </span>
      </span>
    </Link>
  )
}
