'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Sparkles } from 'lucide-react'
import { useBackToClose } from '@/lib/back'
import { cn } from '@/lib/utils'
import { SupportAssistant } from './support-assistant'

const HIDDEN_ROUTES = ['/assistente', '/reels', '/criar']

/** Floating entry point so the WorldChat assistant (like Meta AI) is reachable from every screen. */
export function AssistantLauncher() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  useBackToClose(open, () => setOpen(false))

  useEffect(() => {
    if (open) setMounted(true)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const onHiddenRoute =
    HIDDEN_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`)) || /^\/mensagens\/.+/.test(pathname)

  return (
    <>
      {!onHiddenRoute && (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label={open ? 'Fechar Assistente WorldChat' : 'Abrir Assistente WorldChat'}
          aria-expanded={open}
          className={cn(
            'fixed right-4 z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_16px_40px_-12px_rgba(0,0,0,0.55)] transition active:scale-95 md:bottom-6 md:right-6',
            'bottom-[calc(5.5rem+env(safe-area-inset-bottom))]',
          )}
        >
          <Sparkles className="size-6" aria-hidden />
        </button>
      )}

      {mounted && (
        <div
          role="dialog"
          aria-label="Assistente WorldChat"
          className={cn(
            'fixed inset-x-0 bottom-0 z-[55] h-[min(84dvh,42rem)] overflow-hidden rounded-t-3xl border-t bg-card shadow-2xl',
            'md:inset-auto md:bottom-6 md:right-6 md:h-[min(78dvh,38rem)] md:w-[400px] md:rounded-3xl md:border',
            open ? 'flex flex-col' : 'hidden',
          )}
        >
          <SupportAssistant fill onClose={() => setOpen(false)} />
        </div>
      )}
    </>
  )
}
