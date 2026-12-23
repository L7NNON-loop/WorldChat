'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { AssistantMark } from './assistant-icon'
import { VerifiedBadge } from './avatar'

const HIDDEN_ROUTES = ['/assistente', '/reels', '/criar']

/** Floating shortcut that opens the full-screen WorldAI conversation. */
export function AssistantLauncher() {
  const pathname = usePathname()
  const hidden =
    HIDDEN_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`)) ||
    /^\/mensagens\/.+/.test(pathname) ||
    pathname.startsWith('/p/')

  if (hidden) return null

  return (
    <Link
      href="/assistente"
      aria-label="Abrir WorldAI, assistente verificada"
      className={cn(
        'fixed right-4 z-40 flex items-center gap-2 rounded-full border border-border/70 bg-card/95 p-1.5 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.45)] backdrop-blur transition hover:border-primary/40 active:scale-95 md:bottom-6 md:right-6',
        'bottom-[calc(5.5rem+env(safe-area-inset-bottom))]',
      )}
    >
      <span className="relative shrink-0">
        <AssistantMark className="size-11 rounded-full" iconClassName="size-6" />
        <span className="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-card">
          <VerifiedBadge className="size-4" />
        </span>
      </span>
      <span className="hidden items-center gap-1 pr-3 text-sm font-bold sm:inline-flex">
        WorldAI
        <VerifiedBadge className="size-3.5" />
      </span>
    </Link>
  )
}
