'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Gauge, Home, RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { useConnection } from '@/lib/connection'
import { cn } from '@/lib/utils'
import { DevCredit } from './dev-credit'
import { InstallAppButton } from './install-app-button'
import { Logo } from './logo'
import { ThemeQuickToggle } from './theme-toggle'

const TIPS = [
  'Confirme o Wi-Fi ou os dados móveis.',
  'Desligue e volte a ligar o modo de avião.',
  'Aguarde alguns segundos e tente novamente.',
]

export function OfflineView() {
  const { status, retrying, retry } = useConnection()
  const [waited, setWaited] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), 900)
    return () => window.clearTimeout(timer)
  }, [])

  const mode: 'checking' | 'offline' | 'slow' | 'online' =
    status === 'offline' ? 'offline' : !waited ? 'checking' : status
  const healthy = mode === 'online'
  const slow = mode === 'slow'
  const checking = mode === 'checking'

  const title = healthy
    ? 'A ligação está de volta.'
    : slow
      ? 'A ligação está lenta.'
      : checking
        ? 'A verificar a ligação…'
        : 'Sem ligação à internet.'
  const description = healthy
    ? 'Já conseguimos chegar à WorldChat. Continue para o feed ou explore o que está a acontecer.'
    : slow
      ? 'A rede está a responder devagar. Pode tentar novamente ou instalar a aplicação para voltar ao que já está guardado.'
      : checking
        ? 'Só um instante enquanto confirmamos o acesso à rede.'
        : 'Não conseguimos chegar à WorldChat. Verifique o Wi-Fi ou os dados móveis e tente novamente — o que já foi carregado continua guardado neste dispositivo.'

  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <div className="standalone-shell mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 pb-5 pt-4 sm:px-8 sm:pt-6">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" aria-label="WorldChat — página inicial" className="rounded-xl">
            <Logo />
          </Link>
          <ThemeQuickToggle />
        </header>

        <div className="grid flex-1 items-center gap-8 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] md:gap-12">
          <section aria-labelledby="offline-title" className="order-2 flex min-w-0 flex-col items-start gap-5 md:order-1">
            <span
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em]',
                healthy
                  ? 'border-primary/35 bg-primary/10 text-primary'
                  : slow
                    ? 'border-warning/40 bg-warning/10 text-foreground'
                    : 'border-accent/40 bg-accent/10 text-foreground',
              )}
            >
              <span className="relative flex size-2" aria-hidden>
                {!healthy && <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-50" />}
                <span className="relative inline-flex size-2 rounded-full bg-current" />
              </span>
              {healthy ? 'Ligação restabelecida' : slow ? 'Rede lenta' : 'Modo offline'}
            </span>

            <h1
              id="offline-title"
              className="font-display text-[2.4rem] font-bold leading-[1.02] tracking-tight text-balance sm:text-5xl"
            >
              {title}
            </h1>

            <p className="max-w-md text-pretty text-[15px] leading-relaxed text-muted-foreground">{description}</p>

            <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              {healthy ? (
                <Link
                  href="/"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-semibold text-background shadow-lg shadow-foreground/10 transition hover:bg-foreground/90 active:scale-[0.98]"
                >
                  <Home className="size-4" aria-hidden />
                  Ir para a WorldChat
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={retry}
                  disabled={retrying}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-semibold text-background shadow-lg shadow-foreground/10 transition hover:bg-foreground/90 active:scale-[0.98] disabled:opacity-70"
                >
                  <RefreshCw className={cn('size-4', retrying && 'animate-spin')} aria-hidden />
                  {retrying ? 'A tentar ligar…' : 'Tentar novamente'}
                </button>
              )}
              {!healthy && <InstallAppButton label="Instalar a WorldChat" />}
            </div>

            {!healthy && !checking && (
              <ul className="flex flex-col gap-1.5 text-[13px] text-muted-foreground">
                {TIPS.map((tip) => (
                  <li key={tip} className="flex items-start gap-2">
                    <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Check className="size-2.5" strokeWidth={3} aria-hidden />
                    </span>
                    {tip}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="order-1 min-w-0 md:order-2">
            <div
              role="img"
              aria-label={
                healthy
                  ? 'Emblema da WorldChat com o sinal de rede restabelecido.'
                  : 'Emblema da WorldChat com o sinal de rede interrompido.'
              }
              className="nf-board relative mx-auto flex aspect-[4/3] w-full max-w-[420px] items-center justify-center overflow-hidden rounded-[2.25rem] border shadow-[0_34px_80px_-46px_color-mix(in_srgb,var(--foreground)_70%,transparent)]"
            >
              <div className="nf-grid pointer-events-none absolute inset-0" aria-hidden />
              <div className="relative flex size-44 items-center justify-center" aria-hidden>
                {!healthy && (
                  <>
                    <span className="offline-ring absolute inset-0 rounded-full border border-primary/35" />
                    <span className="offline-ring absolute inset-0 rounded-full border border-accent/35 [animation-delay:1.2s]" />
                  </>
                )}
                <span className="offline-orbit absolute inset-1 rounded-full border border-dashed border-primary/40" />
                <span className="relative flex size-[104px] items-center justify-center rounded-[2rem] bg-card shadow-[0_24px_44px_-22px_rgba(6,59,51,0.55)] ring-1 ring-border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo.webp" alt="" width={72} height={72} className="size-[72px] rounded-[26%]" />
                </span>
                <span
                  className={cn(
                    'absolute bottom-5 right-5 flex size-12 items-center justify-center rounded-2xl border-[3px] border-card shadow-lg transition-colors',
                    healthy ? 'bg-primary text-primary-foreground' : slow ? 'bg-warning text-primary-foreground' : 'bg-foreground text-accent',
                  )}
                >
                  {healthy ? <Wifi className="size-5" /> : slow ? <Gauge className="size-5" /> : <WifiOff className="size-5" />}
                </span>
              </div>
            </div>
          </div>
        </div>

        <footer className="flex flex-col items-center gap-2 border-t pt-4 text-center sm:flex-row sm:justify-between sm:text-left">
          <DevCredit />
          <p className="text-[11px] text-muted-foreground">WorldChat · Modo offline</p>
        </footer>
      </div>
    </main>
  )
}
