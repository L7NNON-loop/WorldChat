'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { AssistantMark } from './assistant-icon'

const HIDDEN_ROUTES = ['/assistente', '/reels', '/criar']

/** Floating shortcut that opens the full-screen WorldChat assistant chat. */
export function AssistantLauncher() {
  const pathname = usePathname()
  const hidden =
    HIDDEN_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`)) || /^\/mensagens\/.+/.test(pathname)

  if (hidden) return null

  return (
    <Link
      href="/assistente"
      aria-label="Abrir Assistente WorldChat"
      className={cn(
        'fixed right-4 z-40 flex items-center gap-2 rounded-full border border-border/70 bg-card/95 p-1.5 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.45)] backdrop-blur transition hover:border-primary/40 active:scale-95 md:bottom-6 md:right-6',
        'bottom-[calc(5.5rem+env(safe-area-inset-bottom))]',
      )}
    >
      <AssistantMark className="size-11 rounded-full" iconClassName="size-6" />
      <span className="hidden pr-3 text-sm font-bold sm:inline">Assistente</span>
    </Link>
  )
}
