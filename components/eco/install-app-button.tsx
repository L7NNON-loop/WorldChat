'use client'

import { Download } from 'lucide-react'
import { cn } from '@/lib/utils'
import { openInstallDialog, useInstallPrompt } from './pwa-register'

export function InstallAppButton({
  className,
  label = 'Instalar aplicação',
  iconClassName,
}: {
  className?: string
  label?: string
  iconClassName?: string
}) {
  const { installed } = useInstallPrompt()
  if (installed) return null
  return (
    <button
      type="button"
      onClick={openInstallDialog}
      className={cn(
        'inline-flex h-12 items-center justify-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground transition hover:bg-muted active:scale-[0.98]',
        className,
      )}
    >
      <Download className={cn('size-4', iconClassName)} aria-hidden />
      {label}
    </button>
  )
}
