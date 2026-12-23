'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { createReport } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { REPORT_REASONS } from '@/lib/constants'
import type { ReportTarget } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Modal } from './modal'

export function ReportModal({
  open,
  onClose,
  title = 'Denunciar',
  targetType,
  targetId,
  targetUid,
}: {
  open: boolean
  onClose: () => void
  title?: string
  targetType: ReportTarget
  targetId: string
  targetUid?: string
}) {
  const { user } = useAuth()
  const [reason, setReason] = useState<string>(REPORT_REASONS[0])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user || busy) return
    setBusy(true)
    try {
      await createReport({ reporterUid: user.uid, targetType, targetId, targetUid, reason, note })
      toast.success('Denúncia enviada. Obrigado por ajudar a manter a WorldChat segura.')
      setNote('')
      setReason(REPORT_REASONS[0])
      onClose()
    } catch {
      toast.error('Não foi possível enviar a denúncia.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={() => !busy && onClose()} title={title}>
      <form onSubmit={submit} className="flex flex-col gap-4 p-4 sm:p-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">Qual é o motivo?</legend>
          {REPORT_REASONS.map((r) => (
            <label
              key={r}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition',
                reason === r ? 'border-primary bg-primary/5 font-semibold' : 'hover:bg-muted',
              )}
            >
              <input
                type="radio"
                name="report-reason"
                value={r}
                checked={reason === r}
                onChange={() => setReason(r)}
                className="size-4 accent-[var(--primary)]"
              />
              {r}
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Detalhes (opcional)
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Conte-nos o que aconteceu..."
            className="resize-none rounded-xl border bg-muted/40 p-3 text-sm font-normal outline-none focus:border-primary focus:bg-background"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="h-11 rounded-full bg-destructive text-sm font-semibold text-background transition disabled:opacity-50"
        >
          {busy ? 'A enviar…' : 'Enviar denúncia'}
        </button>
      </form>
    </Modal>
  )
}
