import { Code2 } from 'lucide-react'
import { DEV_CREDIT } from '@/lib/constants'
import { cn } from '@/lib/utils'

export function DevCredit({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <p
      className={cn(
        'flex items-center justify-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground',
        className,
      )}
    >
      {!compact && <Code2 className="size-3.5 text-primary" aria-hidden />}
      <span>
        Created by: <span className="font-bold text-foreground">{DEV_CREDIT}</span>
      </span>
    </p>
  )
}
