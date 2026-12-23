'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  Download,
  MoreVertical,
  PlusSquare,
  Share2,
  Smartphone,
  Sparkles,
  WifiOff,
  X,
  Zap,
} from 'lucide-react'
import { useBackToClose } from '@/lib/back'
import { cn } from '@/lib/utils'
import {
  closeInstallDialog,
  dismissInstallDialog,
  promptInstall,
  useInstallPrompt,
  type InstallOutcome,
} from './pwa-register'
import { Spinner } from './modal'

const FEATURES = [
  { icon: Zap, title: 'Abre num toque', text: 'Sem passar pela loja de aplicações.' },
  { icon: WifiOff, title: 'Funciona sem ligação', text: 'Volta a mostrar o que já foi carregado.' },
  { icon: Smartphone, title: 'No ecrã principal', text: 'Sempre à mão, como uma app.' },
] as const

type Step = { icon: typeof Share2; text: string }

function manualSteps(platform: 'ios' | 'android' | 'desktop'): { heading: string; steps: Step[]; footnote?: string } {
  if (platform === 'ios') {
    return {
      heading: 'Instale pelo Safari',
      steps: [
        { icon: Share2, text: 'Toque em Partilhar na barra do Safari.' },
        { icon: PlusSquare, text: 'Escolha «Adicionar ao Ecrã Principal».' },
        { icon: Check, text: 'Toque em «Adicionar» para confirmar.' },
      ],
    }
  }
  if (platform === 'android') {
    return {
      heading: 'Instale pelo Chrome',
      steps: [
        { icon: MoreVertical, text: 'Toque no menu ⋮ no canto superior do Chrome.' },
        { icon: Download, text: 'Escolha «Instalar aplicação» ou «Adicionar ao ecrã principal».' },
        { icon: Check, text: 'Confirme em «Instalar».' },
      ],
    }
  }
  return {
    heading: 'Instale pelo navegador',
    steps: [
      { icon: MoreVertical, text: 'Abra o menu do navegador (⋮ ou ⋯).' },
      { icon: Download, text: 'Escolha «Instalar WorldChat» ou «Instalar aplicação».' },
      { icon: Check, text: 'Confirme em «Instalar».' },
    ],
    footnote: 'No Safari do Mac: menu Ficheiro → Adicionar ao Dock.',
  }
}

function Instructions({ platform, inAppBrowser, cancelled }: { platform: 'ios' | 'android' | 'desktop'; inAppBrowser: boolean; cancelled: boolean }) {
  if (inAppBrowser) {
    return (
      <div className="rounded-2xl border border-warning/35 bg-warning/10 p-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-warning/20 text-warning">
            <MoreVertical className="size-4" aria-hidden />
          </span>
          Abra no navegador para instalar
        </p>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Está a ver a WorldChat dentro de outra aplicação. Toque no menu (⋯ ou ⋮), escolha «Abrir no navegador» e instale a
          partir do Chrome ou do Safari.
        </p>
      </div>
    )
  }

  const guide = manualSteps(platform)
  return (
    <div className="flex flex-col gap-3">
      {cancelled && (
        <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs font-medium text-foreground">
          A instalação foi cancelada. Pode tentar novamente pelo menu do navegador:
        </p>
      )}
      <div className="rounded-2xl border bg-muted/40 p-3.5">
        <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          <Sparkles className="size-3.5 text-primary" aria-hidden />
          {guide.heading}
        </p>
        <ol className="flex flex-col gap-2.5">
          {guide.steps.map(({ icon: Icon, text }, index) => (
            <li key={text} className="flex items-start gap-2.5 text-[13px] leading-snug">
              <span className="relative flex size-7 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-sm ring-1 ring-border">
                <Icon className="size-3.5" aria-hidden />
              </span>
              <span className="pt-1 text-foreground/90">
                <span className="mr-1 font-bold text-muted-foreground">{index + 1}.</span>
                {text}
              </span>
            </li>
          ))}
        </ol>
        {guide.footnote && <p className="mt-3 border-t pt-2.5 text-[11px] leading-relaxed text-muted-foreground">{guide.footnote}</p>}
      </div>
    </div>
  )
}

export function InstallDialog() {
  const { dialogOpen, canPrompt, installed, platform, inAppBrowser, promptInstall: runPrompt } = useInstallPrompt()
  const [mounted, setMounted] = useState(false)
  const [outcome, setOutcome] = useState<'idle' | 'working' | InstallOutcome>('idle')
  const panelRef = useRef<HTMLDivElement>(null)

  useBackToClose(dialogOpen, closeInstallDialog)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (dialogOpen) setOutcome('idle')
  }, [dialogOpen])

  useEffect(() => {
    if (!dialogOpen || outcome === 'idle' || outcome === 'working') return
    // The pressed button may have been replaced by the fallback instructions; keep focus inside the dialog.
    const panel = panelRef.current
    const target = panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel
    target?.focus({ preventScroll: true })
  }, [outcome, dialogOpen])

  useEffect(() => {
    if (!dialogOpen) return
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const panel = panelRef.current
    const focusable = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null)

    const focusTimer = window.setTimeout(() => {
      const preferred = panel?.querySelector<HTMLElement>('[data-autofocus]') ?? focusable()[0] ?? panel
      preferred?.focus({ preventScroll: true })
    }, 60)

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        dismissInstallDialog()
        return
      }
      if (event.key !== 'Tab') return
      const items = focusable()
      if (items.length === 0) {
        event.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (!panel?.contains(document.activeElement)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
        return
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus?.({ preventScroll: true })
    }
  }, [dialogOpen])

  if (!mounted || !dialogOpen) return null

  const accepted = outcome === 'accepted'
  const alreadyInstalled = installed && outcome === 'idle'
  const celebratory = accepted || alreadyInstalled
  const nativeReady = canPrompt && outcome === 'idle'
  const working = outcome === 'working'

  async function handleInstall() {
    if (working) return
    setOutcome('working')
    const result = await runPrompt()
    setOutcome(result)
  }

  const title = celebratory ? 'Está pronto!' : 'Instale a WorldChat'
  const description = celebratory
    ? accepted
      ? 'A WorldChat foi adicionada ao seu dispositivo. Procure o novo emblema no ecrã principal.'
      : 'A WorldChat já está instalada neste dispositivo. Abra-a pelo emblema no ecrã principal.'
    : 'Adicione a aplicação ao telemóvel ou computador e abra-a num toque, mesmo sem ligação.'

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-foreground/60 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={dismissInstallDialog}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-dialog-title"
        aria-describedby="install-dialog-desc"
        tabIndex={-1}
        className="relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[2rem] border border-border bg-card text-card-foreground shadow-2xl outline-none animate-in slide-in-from-bottom-8 duration-300 sm:max-w-[26rem] sm:rounded-[2rem] sm:zoom-in-95 sm:slide-in-from-bottom-0"
      >
        <div className="relative shrink-0 overflow-hidden bg-foreground px-6 pb-5 pt-5 text-background">
          <div className="install-dots pointer-events-none absolute inset-0 text-background opacity-[0.16]" aria-hidden />
          <button
            type="button"
            data-autofocus
            onClick={dismissInstallDialog}
            className="absolute right-3.5 top-3.5 z-10 flex size-9 items-center justify-center rounded-full bg-background/10 text-background transition hover:bg-background/20 active:scale-95"
            aria-label="Fechar diálogo de instalação"
          >
            <X className="size-[18px]" aria-hidden />
          </button>

          <div className="relative mx-auto mb-3 flex size-20 items-center justify-center">
            <span className="install-ring absolute inset-0.5 rounded-[1.5rem] border border-background/30" aria-hidden />
            <span className="install-ring absolute inset-0.5 rounded-[1.5rem] border border-background/20 [animation-delay:1.1s]" aria-hidden />
            <img
              src="/logo.webp"
              alt="Emblema da WorldChat"
              width={64}
              height={64}
              className="install-emblem relative size-16 rounded-[26%] shadow-[0_20px_30px_-13px_rgba(0,0,0,0.6)] ring-1 ring-background/25"
            />
            {celebratory && (
              <span className="install-check absolute -bottom-0.5 -right-0.5 flex size-7 items-center justify-center rounded-full border-[3px] border-foreground bg-accent text-accent-foreground shadow-lg">
                <Check className="size-3.5" strokeWidth={3} aria-hidden />
              </span>
            )}
          </div>

          <div className="relative text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-background/60">Aplicação WorldChat</p>
            <h2 id="install-dialog-title" className="mt-0.5 font-display text-2xl font-bold leading-tight tracking-tight text-balance">
              {title}
            </h2>
            <p id="install-dialog-desc" className="mx-auto mt-1 max-w-[19rem] text-pretty text-xs leading-relaxed text-background/70 sm:text-[13px]">
              {description}
            </p>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-6">
          {celebratory ? (
            <>
              <div className="flex items-center gap-3 rounded-2xl border border-primary/25 bg-primary/10 px-4 py-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                  <Sparkles className="size-5" aria-hidden />
                </span>
                <p className="text-[13px] leading-relaxed text-foreground">
                  {accepted
                    ? 'Instalação concluída. O emblema da WorldChat já está no seu dispositivo.'
                    : 'Pode abrir a WorldChat a qualquer momento, sem passar pelo navegador.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeInstallDialog}
                className="flex h-12 w-full items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background transition hover:bg-foreground/90 active:scale-[0.99]"
              >
                Concluir
              </button>
            </>
          ) : (
            <>
              <ul className="grid gap-2">
                {FEATURES.map(({ icon: Icon, title: featureTitle, text }) => (
                  <li key={featureTitle} className="flex items-center gap-3 rounded-2xl border bg-muted/40 px-3 py-2">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold leading-tight">{featureTitle}</span>
                      <span className="block text-[11px] leading-snug text-muted-foreground">{text}</span>
                    </span>
                  </li>
                ))}
              </ul>

              {nativeReady ? (
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={handleInstall}
                    disabled={working}
                    className="group flex h-11 w-full items-center justify-center gap-2 rounded-full brand-gradient text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-105 active:scale-[0.99] disabled:opacity-70"
                  >
                    {working ? <Spinner className="size-4 border-2" /> : <Download className="size-4 transition group-hover:translate-y-0.5" aria-hidden />}
                    {working ? 'A preparar instalação…' : 'Instalar agora'}
                  </button>
                  <button
                    type="button"
                    onClick={dismissInstallDialog}
                    className="mx-auto rounded-full px-4 py-1.5 text-[13px] font-semibold text-muted-foreground transition hover:text-foreground"
                  >
                    Agora não
                  </button>
                </div>
              ) : (
                <>
                  <Instructions platform={platform} inAppBrowser={inAppBrowser} cancelled={outcome === 'dismissed'} />
                  <button
                    type="button"
                    onClick={closeInstallDialog}
                    className={cn(
                      'flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold transition active:scale-[0.99]',
                      inAppBrowser
                        ? 'bg-foreground text-background hover:bg-foreground/90'
                        : 'border bg-card text-foreground hover:bg-muted',
                    )}
                  >
                    {inAppBrowser ? 'Entendi' : 'Voltar à WorldChat'}
                  </button>
                </>
              )}

              <p className="text-center text-[11px] leading-relaxed text-muted-foreground [@media(max-height:600px)]:hidden">
                Sem loja de aplicações. Pode desinstalar quando quiser nas definições do dispositivo.
              </p>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
