import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo.webp"
      alt=""
      aria-hidden
      width={36}
      height={36}
      decoding="async"
      draggable={false}
      className={cn('size-9 shrink-0 rounded-[26%] object-cover grayscale select-none', className)}
    />
  )
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('font-display text-2xl font-bold tracking-tight text-foreground', className)}>
      World<span className="text-primary">Chat</span>
    </span>
  )
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <LogoMark />
      {!compact && <Wordmark />}
      <span className="sr-only">WorldChat</span>
    </span>
  )
}
