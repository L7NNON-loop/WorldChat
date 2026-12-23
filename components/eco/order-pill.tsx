import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import type { OrderStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

const MAP: Record<OrderStatus, { label: string; icon: typeof Clock; cls: string }> = {
  pending: { label: 'Em análise', icon: Clock, cls: 'bg-warning/15 text-warning' },
  active: { label: 'Ativo', icon: CheckCircle2, cls: 'bg-primary/10 text-primary' },
  rejected: { label: 'Recusado', icon: XCircle, cls: 'bg-destructive/10 text-destructive' },
}

export function OrderPill({ status }: { status: OrderStatus }) {
  const { label, icon: Icon, cls } = MAP[status]
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold', cls)}>
      <Icon className="size-3" /> {label}
    </span>
  )
}
