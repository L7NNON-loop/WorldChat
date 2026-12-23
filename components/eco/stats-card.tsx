import { Eye, Heart, Image as ImageIcon, MessageCircle, TrendingUp, Users } from 'lucide-react'
import { formatCount } from '@/lib/constants'
import type { Post, PostStats, StatKey } from '@/lib/types'
import { cn } from '@/lib/utils'

export const STAT_ITEMS: { key: StatKey; label: string; icon: typeof Eye }[] = [
  { key: 'views', label: 'Visualizações', icon: Eye },
  { key: 'likes', label: 'Reações', icon: Heart },
  { key: 'comments', label: 'Comentários', icon: MessageCircle },
  { key: 'followers', label: 'Seguidores', icon: Users },
  { key: 'posts', label: 'Publicações', icon: ImageIcon },
]

/**
 * Creator statistics card shared by the composer preview and published posts.
 * `.on-stage` pins the light palette so it stays legible on the teal surface in both themes.
 */
export function StatsCard({
  stats,
  compact = false,
  className,
}: {
  stats: PostStats
  compact?: boolean
  className?: string
}) {
  const available = STAT_ITEMS.filter((item) => typeof stats[item.key] === 'number')
  const items = compact ? available.slice(0, 4) : available
  if (!items.length) return null

  return (
    <div className={cn('on-stage relative overflow-hidden rounded-2xl text-background', className)}>
      <div aria-hidden className="absolute inset-0 post-text-surface" />
      <div className={cn('relative flex h-full flex-col justify-between', compact ? 'gap-1 p-2' : 'gap-3 p-4 sm:p-5')}>
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              'truncate font-bold uppercase tracking-[0.18em] opacity-75',
              compact ? 'text-[6.5px]' : 'text-[10px]',
            )}
          >
            Estatísticas WorldChat
          </span>
          {!compact && <TrendingUp className="size-4 shrink-0 opacity-80" aria-hidden />}
        </div>

        <dl className={cn('grid grid-cols-2', compact ? 'gap-1' : 'gap-2')}>
          {items.map(({ key, label, icon: Icon }) => (
            <div key={key} className={cn('rounded-xl bg-background/10', compact ? 'px-1.5 py-1' : 'px-3 py-2')}>
              <dt
                className={cn(
                  'flex items-center gap-1 opacity-80',
                  compact ? 'text-[6.5px]' : 'text-[10px] font-semibold',
                )}
              >
                <Icon className={compact ? 'size-2.5 shrink-0' : 'size-3 shrink-0'} aria-hidden />
                <span className="truncate">{label}</span>
              </dt>
              <dd
                className={cn(
                  'font-display font-bold leading-tight tracking-tight tabular-nums',
                  compact ? 'text-[10px]' : 'text-lg sm:text-xl',
                )}
              >
                {formatCount(stats[key] ?? 0)}
              </dd>
            </div>
          ))}
        </dl>

        {!compact && (
          <div className="flex items-center justify-between gap-2 text-[11px] opacity-80">
            <span>Resumo do criador</span>
            <span className="font-display font-extrabold tracking-tight">WorldChat</span>
          </div>
        )}
      </div>
    </div>
  )
}

export function StatsPostSurface({
  post,
  compact = false,
  className,
}: {
  post: Post
  compact?: boolean
  className?: string
}) {
  return <StatsCard stats={post.stats ?? {}} compact={compact} className={className} />
}
