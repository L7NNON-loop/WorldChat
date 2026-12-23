'use client'

import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useBackToClose } from '@/lib/back'
import { cn } from '@/lib/utils'

export function Modal({
  open,
  onClose,
  title,
  children,
  className,
  sheet = true,
}: {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  className?: string
  sheet?: boolean
}) {
  useBackToClose(open, onClose)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Fechar" className="absolute inset-0 bg-foreground/50 backdrop-blur-[2px] animate-in fade-in" onClick={onClose} />
      <div
        className={cn(
          'relative flex max-h-[92dvh] w-full flex-col overflow-hidden bg-card text-card-foreground shadow-2xl animate-in duration-300',
          sheet ? 'rounded-t-3xl slide-in-from-bottom sm:max-w-lg sm:rounded-3xl sm:zoom-in-95 sm:slide-in-from-bottom-0' : 'max-w-lg rounded-3xl zoom-in-95',
          className,
        )}
      >
        {sheet && <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-border sm:hidden" aria-hidden />}
        {title && (
          <div className="flex items-center justify-between border-b px-5 py-3">
            <h2 className="font-display text-base font-semibold">{title}</h2>
            <button onClick={onClose} className="rounded-full p-1.5 hover:bg-muted" aria-label="Fechar">
              <X className="size-5" />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn('inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent', className)}
      aria-hidden
    />
  )
}

export function Processing({ label = 'A processar...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-16" role="status">
      <div className="relative size-14">
        <span className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
        <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-primary border-t-accent" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.webp" alt="" className="absolute inset-3 rounded-full object-cover" />
      </div>
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
    </div>
  )
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <div className="flex size-16 items-center justify-center rounded-full border-2 border-foreground/80">{icon}</div>
      <h3 className="font-display text-xl font-semibold">{title}</h3>
      {text && <p className="max-w-xs text-pretty text-sm leading-relaxed text-muted-foreground">{text}</p>}
      {action}
    </div>
  )
}
