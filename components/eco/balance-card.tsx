import { Wallet } from 'lucide-react'
import { formatMT } from '@/lib/constants'
import type { Post } from '@/lib/types'
import { cn } from '@/lib/utils'

/**
 * Bank-card style surface used to show a published wallet balance. `.on-stage`
 * pins the light palette so it stays legible on the dark teal gradient in both themes.
 */
export function BalanceCard({
  amount,
  method,
  compact = false,
  className,
}: {
  amount: number
  method?: string
  compact?: boolean
  className?: string
}) {
  return (
    <div className={cn('on-stage relative overflow-hidden rounded-2xl text-background', className)}>
      <div aria-hidden className="absolute inset-0 post-text-surface" />
      <div
        className={cn(
          'relative flex h-full flex-col justify-between',
          compact ? 'gap-1 p-2.5' : 'gap-3 p-4 sm:p-5',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              'font-bold uppercase tracking-[0.18em] opacity-75',
              compact ? 'text-[7px]' : 'text-[10px]',
            )}
          >
            Saldo WorldChat
          </span>
          <Wallet className={cn('shrink-0 opacity-80', compact ? 'size-3.5' : 'size-4')} aria-hidden />
        </div>

        <p
          className={cn(
            'font-display font-bold leading-tight tracking-tight text-balance',
            compact ? 'text-[13px]' : 'text-[22px] sm:text-[24px]',
          )}
        >
          {formatMT(amount)}
        </p>

        {compact ? (
          method ? (
            <span className="truncate text-[8px] font-semibold uppercase tracking-wide opacity-75">{method}</span>
          ) : null
        ) : (
          <div className="flex items-center justify-between gap-2 text-[11px] opacity-80">
            <span>Saldo disponível na carteira</span>
            <span className="font-display font-extrabold tracking-tight">WorldChat</span>
          </div>
        )}
      </div>
    </div>
  )
}

export function BalancePostSurface({
  post,
  compact = false,
  className,
}: {
  post: Post
  compact?: boolean
  className?: string
}) {
  return (
    <BalanceCard
      amount={post.balance?.amount ?? 0}
      method={post.balance?.method}
      compact={compact}
      className={className}
    />
  )
}
