'use client'

import { useEffect, useState } from 'react'
import { BellOff, BellRing } from 'lucide-react'
import { toast } from 'sonner'
import { disableAlerts, enableAlerts, useAlertSettings } from '@/lib/browser-notifications'
import { cn } from '@/lib/utils'

/**
 * Card that asks the browser for notification permission and toggles background alerts
 * for new stories and messages.
 */
export function NotificationToggle({ className }: { className?: string }) {
  const settings = useAlertSettings()
  const [busy, setBusy] = useState(false)
  const [ios, setIos] = useState(false)

  useEffect(() => {
    const ua = navigator.userAgent
    const touchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
    setIos(/iPad|iPhone|iPod/.test(ua) || touchMac)
  }, [])

  async function toggle() {
    if (busy) return
    if (settings.enabled) {
      disableAlerts()
      toast.success('Notificações desativadas.')
      return
    }
    setBusy(true)
    try {
      const next = await enableAlerts()
      if (next.enabled) {
        toast.success('Notificações ativadas.', {
          description: 'Vai ser avisado de mensagens, publicações e interações, mesmo com a app fechada.',
        })
      } else if (next.permission === 'denied') {
        toast.error('O navegador bloqueou as notificações. Ative-as nas definições do site.')
      } else if (next.permission === 'default') {
        toast.message('Aviso do dispositivo não ativado.', {
          description: 'Permissão do navegador não concedida. Vai continuar a ver avisos de mensagens dentro da app.',
        })
      }
    } finally {
      setBusy(false)
    }
  }

  if (!settings.supported) {
    return (
      <div className={cn('flex items-start gap-3 rounded-2xl border bg-card p-4', className)}>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <BellOff className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">Notificações indisponíveis</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {ios
              ? 'No iPhone e iPad, instale primeiro a WorldChat: no Safari toque em Partilhar → Adicionar ao Ecrã Principal e ative as notificações dentro da app instalada.'
              : 'Este navegador não suporta notificações. Instale a WorldChat ou abra-a no Chrome, Safari ou Edge.'}
          </p>
        </div>
      </div>
    )
  }

  if (settings.permission === 'denied') {
    return (
      <div className={cn('flex items-start gap-3 rounded-2xl border bg-card p-4', className)}>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <BellOff className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">Notificações bloqueadas</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            Ative as notificações para este site nas definições do navegador (ícone do cadeado na barra de endereço) e
            volte a tentar.
          </p>
        </div>
      </div>
    )
  }

  const description = settings.enabled
    ? 'Ativas. Será avisado de mensagens, publicações e interações mesmo com a app fechada.'
    : settings.permission === 'granted'
      ? 'Pausadas. Ligue para voltar a receber avisos de mensagens, publicações e interações.'
      : 'Ative para receber avisos de mensagens, publicações e interações no dispositivo, mesmo com a app fechada. Com a app aberta, os avisos aparecem dentro da própria app.'

  return (
    <div className={cn('flex items-center gap-3 rounded-2xl border bg-card p-4', className)}>
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-xl',
          settings.enabled ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
        )}
      >
        <BellRing className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-semibold">
          Mensagens e publicações
          {settings.enabled && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
              Ativas
            </span>
          )}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          {description}
          {ios && !settings.installed && (
            <>
              {' '}
              <strong className="font-semibold text-foreground">
                No iPhone/iPad, instale a app pelo Safari (Partilhar → Adicionar ao Ecrã Principal) para receber notificações.
              </strong>
            </>
          )}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={settings.enabled}
        aria-label="Notificações de mensagens, publicações e interações"
        onClick={toggle}
        disabled={busy}
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60',
          settings.enabled ? 'bg-primary' : 'bg-foreground/25',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'absolute top-0.5 size-6 rounded-full bg-background shadow-sm transition-all',
            settings.enabled ? 'left-[22px]' : 'left-0.5',
          )}
        />
      </button>
    </div>
  )
}
