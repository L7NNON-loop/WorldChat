import { Clapperboard, Megaphone } from 'lucide-react'
import { activeAd, postKind, safeMediaFilter } from '@/lib/constants'
import type { Post } from '@/lib/types'
import { cn } from '@/lib/utils'
import { BalancePostSurface } from './balance-card'
import { StatsPostSurface } from './stats-card'
import { TextPostSurface } from './text-post'

/** Square preview tile used in profile and explore grids. */
export function PostThumb({ post, className, imgClassName }: { post: Post; className?: string; imgClassName?: string }) {
  const kind = postKind(post)
  const ad = activeAd(post)
  const filter = safeMediaFilter(post.mediaFilter)
  const adBadge = ad ? (
    <span className="absolute left-1.5 top-1.5 z-10 flex max-w-[calc(100%-0.75rem)] items-center gap-1 rounded-full bg-foreground/75 px-1.5 py-0.5 text-[9px] font-bold leading-none text-background backdrop-blur">
      <Megaphone className="size-2.5 shrink-0" aria-hidden />
      <span className="truncate">Patrocinado</span>
    </span>
  ) : null

  if (kind === 'text') {
    return (
      <>
        <TextPostSurface
          post={post}
          className={cn('size-full p-2.5', className)}
          textClassName="line-clamp-5 text-[11px] leading-snug sm:text-xs"
          showQuote={false}
        />
        {adBadge}
      </>
    )
  }
  if (kind === 'balance') {
    return (
      <>
        <BalancePostSurface post={post} compact className={cn('size-full rounded-none', className)} />
        {adBadge}
      </>
    )
  }
  if (kind === 'stats') {
    return (
      <>
        <StatsPostSurface post={post} compact className={cn('size-full rounded-none', className)} />
        {adBadge}
      </>
    )
  }
  if (kind === 'video') {
    return (
      <>
        <video
          src={post.mediaUrl}
          className={cn('size-full object-cover', imgClassName)}
          style={filter ? { filter } : undefined}
          muted
          playsInline
          preload="metadata"
        />
        <Clapperboard className="absolute right-2 top-2 size-4 text-background drop-shadow" />
        {adBadge}
      </>
    )
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={post.mediaUrl}
        alt={post.caption || 'Publicação'}
        loading="lazy"
        decoding="async"
        style={filter ? { filter } : undefined}
        className={cn('size-full object-cover', imgClassName)}
      />
      {adBadge}
    </>
  )
}
