'use client'

import { Toaster } from 'sonner'
import { AlertCircle, Check, Info, Loader2, TriangleAlert } from 'lucide-react'

/**
 * Floating notification capsule used for every quick message (friend requests,
 * follows, shares, errors). Rendered unstyled so it matches the WorldChat surfaces
 * instead of Sonner's default colored boxes.
 */
export function AppToaster() {
  return (
    <Toaster
      position="bottom-center"
      offset={{ bottom: 24 }}
      mobileOffset={{ bottom: 92 }}
      visibleToasts={2}
      closeButton
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'group/toast pointer-events-auto flex w-[min(calc(100vw-1.5rem),22rem)] items-center gap-3 rounded-2xl border border-border/70 bg-card/95 px-3.5 py-3 text-[13px] font-medium leading-snug text-card-foreground shadow-[0_22px_50px_-22px_rgba(0,0,0,0.55)] backdrop-blur-xl animate-rise',
          title: 'min-w-0 flex-1 text-pretty',
          description: 'text-xs text-muted-foreground',
          icon: 'flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary group-data-[type=error]/toast:bg-destructive/12 group-data-[type=error]/toast:text-destructive group-data-[type=warning]/toast:bg-warning/15 group-data-[type=warning]/toast:text-warning [&>svg]:size-[18px]',
          closeButton:
            'order-last -mr-1 flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground [&>svg]:size-3.5',
          actionButton: 'h-8 shrink-0 rounded-full bg-foreground px-3 text-xs font-semibold text-background',
          cancelButton: 'h-8 shrink-0 rounded-full bg-muted px-3 text-xs font-semibold text-foreground',
          loader: 'size-4',
        },
      }}
      icons={{
        success: <Check className="size-[18px]" strokeWidth={2.6} />,
        error: <AlertCircle className="size-[18px]" strokeWidth={2.2} />,
        info: <Info className="size-[18px]" strokeWidth={2.2} />,
        warning: <TriangleAlert className="size-[18px]" strokeWidth={2.2} />,
        loading: <Loader2 className="size-[18px] animate-spin" strokeWidth={2.2} />,
      }}
    />
  )
}
