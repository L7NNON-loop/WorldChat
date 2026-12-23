'use client'

import { useEffect, useRef, useState } from 'react'
import { Gauge, RefreshCw, WifiOff, X } from 'lucide-react'
import { toast } from 'sonner'
import { useConnection } from '@/lib/connection'
import { cn } from '@/lib/utils'

/**
 * Global status pill for network trouble. Offline is announced assertively; a slow network is just a quiet heads-up
 * that can be dismissed until the connection changes again.
 */
export function ConnectionStatus() {
  const { status, retrying, retry } = useConnection()
  const [slowDismissed, setSlowDismissed] = useState(false)
  const previous = useRef(status)

  useEffect(() => {
    const was = previous.current
    if (status === 'online') setSlowDismissed(false)
    if (was !== 'online' && status === 'online') {
      toast.success('Ligação restabelecida.', { id: 'ecochat-connection', duration: 2600 })
    } else if (was === 'offline' && status === 'slow') {
      toast.message('A ligação voltou, mas está lenta.', { id: 'ecochat-connection', duration: 3200 })
    }
    previous.current = status
  }, [status])

  const offline = status === 'offline'
  const show = offline || (status === 'slow' && !slowDismissed)
  if (!show) return null

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[120] flex justify-center px-3 pt-[max(0.6rem,env(safe-area-inset-top))]">
      <div
        role={offline ? 'alert' : 'status'}
        aria-live={offline ? 'assertive' : 'polite'}
        className={cn(
          'pointer-events-auto flex w-full max-w-md items-center gap-2.5 rounded-2xl border py-2 pl-2.5 pr-2 shadow-[0_18px_50px_-18px_rgba(0,0,0,0.55)] backdrop-blur-xl animate-in fade-in slide-in-from-top-3 duration-300',
          offline
            ? 'border-foreground/10 bg-foreground text-background'
            : 'border-warning/35 bg-card/95 text-foreground',
        )}
      >
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-xl',
            offline ? 'bg-background/12 text-accent' : 'bg-warning/15 text-warning',
          )}
          aria-hidden
        >
          {offline ? <WifiOff className="size-[18px]" /> : <Gauge className="size-[18px]" />}
        </span>

        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13px] font-semibold">{offline ? (retrying ? 'A tentar ligar…' : 'Sem ligação à internet') : 'Ligação lenta'}</p>
          <p className={cn('truncate text-[11px]', offline ? 'text-background/65' : 'text-muted-foreground')}>
            {offline
              ? retrying
                ? 'A procurar rede. Um instante.'
                : 'A mostrar conteúdo guardado.'
              : 'As publicações podem demorar um pouco mais.'}
          </p>
        </div>

        {offline ? (
          <button
            type="button"
            onClick={retry}
            disabled={retrying}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-background px-3 text-xs font-bold text-foreground transition hover:bg-background/90 active:scale-[0.97] disabled:opacity-60"
          >
            <RefreshCw className={cn('size-3.5', retrying && 'animate-spin')} aria-hidden />
            Tentar
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSlowDismissed(true)}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Ocultar aviso de ligação lenta"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
    </div>
  )
}
