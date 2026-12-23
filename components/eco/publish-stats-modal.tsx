'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Check } from 'lucide-react'
import { createPost } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { formatCount } from '@/lib/constants'
import type { PostStats, StatKey } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Modal, Spinner } from './modal'
import { STAT_ITEMS, StatsCard } from './stats-card'

const ALL_KEYS = STAT_ITEMS.map((item) => item.key)

/** Lets a creator tick which statistics to show and publish them as a card post. */
export function PublishStatsModal({
  open,
  onClose,
  values,
}: {
  open: boolean
  onClose: () => void
  values: Record<StatKey, number>
}) {
  const { user } = useAuth()
  const router = useRouter()
  const [picked, setPicked] = useState<StatKey[]>(ALL_KEYS)
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setPicked(ALL_KEYS)
    setCaption('')
  }, [open])

  const selected: PostStats = {}
  for (const key of picked) selected[key] = values[key] ?? 0

  function toggle(key: StatKey) {
    setPicked((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : ALL_KEYS.filter((item) => item === key || prev.includes(item)),
    )
  }

  async function publish() {
    if (!user || busy || !picked.length) return
    setBusy(true)
    try {
      const id = await createPost(user.uid, {
        type: 'stats',
        caption: caption.trim().slice(0, 300),
        stats: selected,
      })
      toast.success('Estatísticas publicadas!')
      onClose()
      // Let the modal release its history entry before opening the published card,
      // otherwise the overlay's cleanup pops the new route right after it is pushed.
      window.setTimeout(() => router.push(`/p/${id}`), 120)
    } catch (error) {
      toast.error(
        error instanceof Error && error.message ? error.message : 'Não foi possível publicar as estatísticas.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Publicar estatísticas">
      <div className="flex flex-col gap-4 px-5 pb-5 pt-4">
        {picked.length > 0 ? (
          <StatsCard stats={selected} className="min-h-[156px] w-full" />
        ) : (
          <p className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">
            Marque pelo menos uma estatística para ver o card.
          </p>
        )}

        <fieldset className="flex flex-col gap-1.5">
          <legend className="pb-1 text-sm font-semibold">Marque o que quer mostrar</legend>
          {STAT_ITEMS.map(({ key, label, icon: Icon }) => {
            const checked = picked.includes(key)
            return (
              <button
                key={key}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggle(key)}
                className={cn(
                  'flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition',
                  checked ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/60',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-md border transition',
                    checked ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                  )}
                >
                  {checked && <Check className="size-3.5" strokeWidth={3} />}
                </span>
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 text-sm font-medium">{label}</span>
                <span className="shrink-0 font-display text-sm font-bold tabular-nums">{formatCount(values[key] ?? 0)}</span>
              </button>
            )
          })}
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="stats-caption" className="text-sm font-semibold">
            Legenda <span className="font-normal text-muted-foreground">(opcional)</span>
          </label>
          <textarea
            id="stats-caption"
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            rows={2}
            maxLength={300}
            placeholder="Ex.: Obrigado a todos que acompanham o meu conteúdo!"
            className="resize-none rounded-2xl border bg-background px-3.5 py-2.5 text-sm leading-relaxed outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <button
          type="button"
          onClick={publish}
          disabled={busy || picked.length === 0}
          className="flex h-11 items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
        >
          {busy && <Spinner className="size-4" />}
          {busy ? 'A publicar...' : 'Publicar estatísticas'}
        </button>
      </div>
    </Modal>
  )
}
