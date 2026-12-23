import { BadgeCheck } from 'lucide-react'
import { isVerified } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { UserProfile } from '@/lib/types'

export function Avatar({
  user,
  size = 40,
  ring,
  seen,
  online,
  className,
}: {
  user?: Pick<UserProfile, 'name' | 'username' | 'avatar'> | null
  size?: number
  ring?: boolean
  seen?: boolean
  online?: boolean
  className?: string
}) {
  const initials = (user?.name?.trim() || user?.username?.trim() || '?')
    .split(/[\s._-]+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  const inner = (
    <span
      className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-display font-semibold text-muted-foreground"
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.36) }}
    >
      {user?.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={user.avatar} alt="" className="size-full object-cover" />
      ) : (
        initials
      )}
    </span>
  )
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      {ring ? (
        <span className={cn('rounded-full p-[2.5px]', seen ? 'bg-border' : 'story-ring')}>
          <span className="block rounded-full bg-background p-[2px]">{inner}</span>
        </span>
      ) : (
        inner
      )}
      {online && (
        <span
          className={cn(
            'absolute bottom-0 right-0 rounded-full border-2 border-background bg-online',
            size >= 48 ? 'size-3.5' : size >= 34 ? 'size-3' : 'size-2.5',
          )}
          aria-label="Online"
        />
      )}
    </span>
  )
}

export function VerifiedBadge({ className }: { className?: string }) {
  return (
    <BadgeCheck
      className={cn('size-3.5 shrink-0 fill-primary text-primary-foreground', className)}
      aria-label="Conta verificada"
    />
  )
}

export function UserName({ user, className }: { user?: UserProfile | null; className?: string }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1 font-semibold', className)}>
      <span className="truncate">{user?.username ?? '...'}</span>
      {isVerified(user) && <VerifiedBadge />}
    </span>
  )
}
