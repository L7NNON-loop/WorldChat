'use client'

import { useEffect, useState } from 'react'
import { BellRing } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { useRtdb } from '@/lib/hooks'
import { Modal } from './modal'

type MaintenanceAlert = { id?: string; text?: string; updatedAt?: number }

/** One-time maintenance dialog: every account sees each published alert once on its next visit. */
export function MaintenanceAlert() {
  const { user } = useAuth()
  const { data: alert } = useRtdb<MaintenanceAlert>('settings/maintenance_alert')
  const [open, setOpen] = useState(false)
  const alertId = alert?.id || (alert?.updatedAt ? `t-${alert.updatedAt}` : '')
  const storageKey = user && alertId ? `wc-maintenance-seen:${user.uid}` : ''

  useEffect(() => {
    if (!storageKey || !alert?.text) {
      setOpen(false)
      return
    }
    let seen = false
    try {
      seen = window.localStorage.getItem(storageKey) === alertId
    } catch {
      seen = false
    }
    setOpen(!seen)
  }, [storageKey, alertId, alert?.text])

  function dismiss() {
    if (storageKey && alertId) {
      try {
        window.localStorage.setItem(storageKey, alertId)
      } catch {
        /* private mode: the dialog simply reappears next time */
      }
    }
    setOpen(false)
  }

  return (
    <Modal open={open} onClose={dismiss} title="Aviso de manutenção" className="sm:max-w-md">
      <div className="flex flex-col gap-4 p-5">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-warning/15 text-warning">
          <BellRing className="size-6" aria-hidden />
        </span>
        <p className="whitespace-pre-line break-words text-sm leading-relaxed text-foreground/90">{alert?.text}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          A equipa WorldChat está a trabalhar para melhorar o serviço. Obrigado pela paciência.
        </p>
        <button
          type="button"
          onClick={dismiss}
          className="h-11 rounded-full bg-foreground text-sm font-bold text-background transition hover:bg-foreground/90 active:scale-[0.99]"
        >
          Entendi
        </button>
      </div>
    </Modal>
  )
}
