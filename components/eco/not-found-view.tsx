'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Compass, Home, Link2Off, WifiOff } from 'lucide-react'
import { DevCredit } from './dev-credit'
import { InstallAppButton } from './install-app-button'
import { Logo } from './logo'
import { ThemeQuickToggle } from './theme-toggle'

const LEAF_PATH =
  'M 118 414 C 132 386 144 360 150 338 C 104 286 112 196 176 144 C 220 108 292 94 386 96 C 396 186 366 272 296 326 C 250 360 196 364 158 344 C 150 370 136 396 118 414 Z'

function LostPath() {
  const pathname = usePathname()
  if (!pathname || pathname === '/') return null
  let readable = pathname
  try {
    readable = decodeURIComponent(pathname)
  } catch {
    /* keep the encoded path if it is malformed */
  }
  const shown = readable.length > 46 ? `${readable.slice(0, 45)}…` : readable
  return (
    <p className="flex max-w-full items-center gap-2 rounded-xl border border-dashed bg-muted/50 px-3 py-2 font-mono text-[11px] text-muted-foreground">
      <Link2Off className="size-3.5 shrink-0 text-accent" aria-hidden />
      <span className="truncate">
        Endereço não encontrado: <span className="font-semibold text-foreground">{shown}</span>
      </span>
    </p>
  )
}

function NotFoundScene() {
  return (
    <div className="nf-board relative aspect-[28/22] w-full overflow-hidden rounded-[2.25rem] border shadow-[0_34px_80px_-46px_color-mix(in_srgb,var(--foreground)_70%,transparent)]">
      <div className="nf-grid pointer-events-none absolute inset-0" aria-hidden />
      <svg
        viewBox="0 0 560 440"
        className="relative block h-full w-full"
        role="img"
        aria-label="Ilustração animada: uma folha-mensagem à procura da página 404, com uma bússola no zero."
      >
        <defs>
          <linearGradient id="nf-digit" x1="88" y1="0" x2="472" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--primary)" />
            <stop offset=".52" stopColor="#2DD4BF" />
            <stop offset="1" stopColor="var(--accent)" />
          </linearGradient>
          <linearGradient id="nf-leaf" x1="150" y1="108" x2="340" y2="352" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset=".4" stopColor="#DCFCF0" />
            <stop offset=".78" stopColor="#8DF2D9" />
            <stop offset="1" stopColor="#4FE3CB" />
          </linearGradient>
        </defs>

        {/* Órbita pontilhada por onde a folha-mensagem vagueia. */}
        <ellipse
          cx="280"
          cy="228"
          rx="226"
          ry="146"
          transform="rotate(-7 280 228)"
          fill="none"
          stroke="var(--primary)"
          strokeOpacity=".3"
          strokeWidth="2.5"
          strokeDasharray="2 13"
          strokeLinecap="round"
          className="nf-trail"
        />

        {/* 404 desenhado à mão, com o zero transformado em bússola. */}
        <g fill="none" stroke="url(#nf-digit)" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round">
          <path d="M 145 170 L 91 262 H 165 M 145 170 V 322" pathLength="1" className="nf-digit" />
          <ellipse cx="297" cy="246" rx="64" ry="76" pathLength="1" className="nf-digit [animation-delay:220ms]" />
          <path d="M 449 170 L 395 262 H 469 M 449 170 V 322" pathLength="1" className="nf-digit [animation-delay:420ms]" />
        </g>

        <g className="nf-compass">
          <circle
            cx="297"
            cy="246"
            r="35"
            fill="none"
            stroke="var(--accent)"
            strokeOpacity=".65"
            strokeWidth="2.5"
            strokeDasharray="3 9"
            strokeLinecap="round"
            className="nf-compass-ring"
          />
          <path d="M 297 220 L 305 246 L 297 272 L 289 246 Z" fill="var(--accent)" fillOpacity=".9" />
          <circle cx="297" cy="246" r="4" fill="var(--card)" />
        </g>

        {/* Brilhos discretos. */}
        <g transform="translate(84 104)">
          <path
            d="M 0 -11 C 1.8 -2.8 2.8 -1.8 11 0 C 2.8 1.8 1.8 2.8 0 11 C -1.8 2.8 -2.8 1.8 -11 0 C -2.8 -1.8 -1.8 -2.8 0 -11 Z"
            fill="var(--accent)"
            className="nf-spark"
          />
        </g>
        <g transform="translate(486 136) scale(.72)">
          <path
            d="M 0 -11 C 1.8 -2.8 2.8 -1.8 11 0 C 2.8 1.8 1.8 2.8 0 11 C -1.8 2.8 -2.8 1.8 -11 0 C -2.8 -1.8 -1.8 -2.8 0 -11 Z"
            fill="var(--primary)"
            className="nf-spark [animation-delay:1.3s]"
          />
        </g>

        {/* A folha-mensagem: mascote feito do mesmo traço do emblema. */}
        <g className="nf-mascot-roam">
          <g className="nf-mascot-bob">
            <g transform="scale(0.25) translate(-252 -254)">
              <path d={LEAF_PATH} fill="url(#nf-leaf)" stroke="var(--card)" strokeWidth="22" strokeLinejoin="round" />
            </g>
            <g className="nf-eyes">
              <ellipse cx="-7" cy="-8" rx="3.8" ry="4.5" fill="#063B33" />
              <ellipse cx="11" cy="-10" rx="3.8" ry="4.5" fill="#063B33" />
              <circle cx="-5.8" cy="-9.6" r="1.3" fill="#FFFFFF" opacity=".9" />
              <circle cx="12.2" cy="-11.6" r="1.3" fill="#FFFFFF" opacity=".9" />
            </g>
            <path d="M -3 6 Q 3.5 12.5 10 5.5" fill="none" stroke="#063B33" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="-19" cy="5" r="4.5" fill="var(--accent)" opacity=".42" />
            <circle cx="20" cy="2" r="4" fill="var(--accent)" opacity=".36" />
          </g>
        </g>
      </svg>
    </div>
  )
}

export function NotFoundView() {
  return (
    <main className="relative flex min-h-dvh flex-col overflow-x-clip bg-background">
      <div className="standalone-shell mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-5 pt-4 sm:px-8 sm:pt-6">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" aria-label="WorldChat — página inicial" className="rounded-xl">
            <Logo />
          </Link>
          <ThemeQuickToggle />
        </header>

        <div className="grid flex-1 items-center gap-7 py-7 lg:grid-cols-[minmax(0,0.98fr)_minmax(0,1.02fr)] lg:gap-12 lg:py-10">
          <section aria-labelledby="not-found-title" className="order-2 flex min-w-0 flex-col items-start gap-5 lg:order-1">
            <span className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-foreground">
              <span className="relative flex size-2" aria-hidden>
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-70" />
                <span className="relative inline-flex size-2 rounded-full bg-accent" />
              </span>
              Erro 404 · Fora de rota
            </span>

            <h1
              id="not-found-title"
              className="font-display text-[2.65rem] font-bold leading-[0.98] tracking-tight text-balance sm:text-6xl lg:text-[4.3rem]"
            >
              Esta página{' '}
              <span className="relative inline-block text-primary">
                saiu do mapa.
                <svg
                  viewBox="0 0 300 14"
                  preserveAspectRatio="none"
                  className="absolute -bottom-2 left-0 h-3 w-full overflow-visible text-accent"
                  fill="none"
                  aria-hidden
                >
                  <path
                    d="M3 9 C 58 3 100 12 150 7 S 240 3 297 8"
                    stroke="currentColor"
                    strokeWidth="5"
                    strokeLinecap="round"
                    pathLength="1"
                    className="nf-underline"
                  />
                </svg>
              </span>
            </h1>

            <p className="max-w-md text-pretty text-[15px] leading-relaxed text-muted-foreground sm:text-base">
              O endereço que abriu não existe, mudou de sítio ou foi arquivado. A conversa continua no feed — volte ao
              início ou explore o que está a acontecer na WorldChat.
            </p>

            <LostPath />

            <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href="/"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-semibold text-background shadow-lg shadow-foreground/10 transition hover:bg-foreground/90 active:scale-[0.98]"
              >
                <Home className="size-4" aria-hidden />
                Voltar ao início
              </Link>
              <Link
                href="/explorar"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground transition hover:bg-muted active:scale-[0.98]"
              >
                <Compass className="size-4 text-primary" aria-hidden />
                Explorar
              </Link>
              <InstallAppButton label="Instalar aplicação" className="h-12" />
            </div>

            <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
              <WifiOff className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
              A WorldChat instalada abre num toque e volta a mostrar o que já foi carregado mesmo sem ligação.
            </p>
          </section>

          <div className="order-1 min-w-0 lg:order-2">
            <NotFoundScene />
          </div>
        </div>

        <footer className="flex flex-col items-center gap-2 border-t pt-4 text-center sm:flex-row sm:justify-between sm:text-left">
          <DevCredit />
          <p className="text-[11px] text-muted-foreground">WorldChat · Erro 404</p>
        </footer>
      </div>
    </main>
  )
}
