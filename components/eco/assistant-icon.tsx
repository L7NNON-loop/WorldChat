import { cn } from '@/lib/utils'

/** WorldChat assistant emblem: twin sparkles inside the brand gradient tile. */
export function AssistantMark({
  className,
  iconClassName,
}: {
  className?: string
  iconClassName?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'assistant-mark inline-flex shrink-0 items-center justify-center rounded-[34%] shadow-sm shadow-primary/25',
        className,
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" className={cn('size-[60%]', iconClassName)} aria-hidden>
        <path
          d="M10.8 3.4c.64 4.42 1.78 5.56 6.2 6.2-4.42.64-5.56 1.78-6.2 6.2-.64-4.42-1.78-5.56-6.2-6.2 4.42-.64 5.56-1.78 6.2-6.2Z"
          fill="currentColor"
        />
        <path
          d="M18.3 13.1c.32 2.1.87 2.65 2.97 2.97-2.1.32-2.65.87-2.97 2.97-.32-2.1-.87-2.65-2.97-2.97 2.1-.32 2.65-.87 2.97-2.97Z"
          fill="currentColor"
          opacity="0.85"
        />
      </svg>
    </span>
  )
}
