'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  BadgeCheck,
  CheckCircle2,
  Clock3,
  FileText,
  ImageUp,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { IDENTITY_REVIEW_MS, logout, submitIdentityCheck } from '@/lib/api'
import { formatDate, timeAgo } from '@/lib/constants'
import { useRtdb } from '@/lib/hooks'
import type { IdentityCheck, UserProfile } from '@/lib/types'
import { uploadMedia } from '@/lib/upload'
import { cn } from '@/lib/utils'

function formatRemaining(ms: number) {
  if (ms <= 0) return 'fase final'
  const totalMinutes = Math.ceil(ms / 60000)
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  if (h <= 0) return `${m} min`
  if (m === 0) return `${h} h`
  return `${h} h ${m} min`
}

/**
 * Document + portrait identity review. The owner uploads both images, waits for
 * the quick analysis (5 h SLA) and reads the team's answer here: activated,
 * unbanned or rejected with instructions.
 */
export function IdentityCheckPanel({ profile, className }: { profile: UserProfile; className?: string }) {
  const { data: check, loading } = useRtdb<IdentityCheck>(`identityChecks/${profile.uid}`)
  const [docFile, setDocFile] = useState<File | null>(null)
  const [portraitFile, setPortraitFile] = useState<File | null>(null)
  const [docPreview, setDocPreview] = useState('')
  const [portraitPreview, setPortraitPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [now, setNow] = useState(0)

  useEffect(() => {
    setNow(Date.now())
  }, [])

  useEffect(() => {
    if (check?.status !== 'pending') return
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [check?.status])

  function pickDoc(file: File | null) {
    if (docPreview.startsWith('blob:')) URL.revokeObjectURL(docPreview)
    setDocFile(file)
    setDocPreview(file ? URL.createObjectURL(file) : '')
  }

  function pickPortrait(file: File | null) {
    if (portraitPreview.startsWith('blob:')) URL.revokeObjectURL(portraitPreview)
    setPortraitFile(file)
    setPortraitPreview(file ? URL.createObjectURL(file) : '')
  }

  async function submit() {
    if (busy) return
    if (!docFile || !portraitFile) {
      toast.error('Envie a imagem do documento e o retrato.')
      return
    }
    setBusy(true)
    try {
      const [documentUrl, portraitUrl] = await Promise.all([
        uploadMedia(docFile, 'identity-documents', profile.uid, { maxSize: 1400, quality: 0.8 }),
        uploadMedia(portraitFile, 'identity-portraits', profile.uid, { maxSize: 1000, quality: 0.8 }),
      ])
      await submitIdentityCheck(profile.uid, { documentUrl, portraitUrl })
      pickDoc(null)
      pickPortrait(null)
      setFormOpen(false)
      toast.success('Documentos enviados. A análise rápida leva até 5 horas.')
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível enviar os documentos.')
    } finally {
      setBusy(false)
    }
  }

  const status = check?.status
  const showForm = !loading && (status === undefined || status === 'rejected' || (status === 'pending' && formOpen))

  return (
    <section className={cn('flex min-w-0 flex-col gap-3', className)} aria-label="Verificação de identidade">
      {loading && (
        <div className="flex items-center gap-2 rounded-2xl border bg-card px-4 py-3 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> A carregar o estado da análise...
        </div>
      )}

      {status === 'pending' && check && (
        <div className="flex flex-col gap-3 rounded-3xl border border-warning/30 bg-warning/[0.06] p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-warning/15 text-warning">
              <Clock3 className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-bold leading-tight">Análise em curso</h2>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                Recebemos o seu documento e retrato. A análise rápida leva até 5 horas e a resposta aparece aqui mesmo.
              </p>
            </div>
          </div>
          <PendingProgress check={check} now={now} />
          <div className="flex items-center gap-2">
            <MiniShot src={check.documentUrl} label="Documento" icon={<FileText className="size-3.5" />} />
            <MiniShot src={check.portraitUrl} label="Retrato" icon={<UserRound className="size-3.5" />} />
            <span className="ml-auto text-right text-[11px] leading-relaxed text-muted-foreground">
              Enviado {timeAgo(check.createdAt)}
              <br />
              só a equipa vê
            </span>
          </div>
          <button
            type="button"
            onClick={() => setFormOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 self-start text-xs font-semibold text-primary hover:underline"
          >
            <RotateCcw className="size-3.5" /> {formOpen ? 'Ocultar envio' : 'Enviar novos documentos'}
          </button>
        </div>
      )}

      {status === 'rejected' && check && (
        <div className="flex flex-col gap-3 rounded-3xl border border-destructive/30 bg-destructive/[0.06] p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-destructive/12 text-destructive">
              <ShieldAlert className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-bold leading-tight">Precisamos de novos documentos</h2>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                A análise não conseguiu confirmar a sua identidade. Envie novamente fotografias nítidas.
              </p>
            </div>
          </div>
          <AnalysisMessage message={check.message} when={check.decidedAt} />
        </div>
      )}

      {status === 'approved' && check && (
        <div className="flex flex-col gap-3 rounded-3xl brand-gradient p-4 text-primary-foreground shadow-xl shadow-primary/20 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-background/20">
              <CheckCircle2 className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-bold leading-tight">
                {check.outcome === 'unbanned' ? 'Conta desbanida e ativada' : 'Conta ativada e verificada'}
              </h2>
              <p className="mt-0.5 text-[13px] leading-relaxed opacity-90">
                {check.outcome === 'unbanned'
                  ? 'A equipa desbaniu a sua conta depois de confirmar a sua identidade. O emblema de verificação já está ativo.'
                  : 'A equipa confirmou a sua identidade. O emblema de verificação já aparece no seu perfil.'}
              </p>
            </div>
          </div>
          <div className="rounded-2xl bg-background/15 px-3.5 py-2.5 text-[13px] leading-relaxed">
            <span className="mb-0.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest opacity-80">
              <BadgeCheck className="size-3.5" /> Resposta da análise
            </span>
            {check.message}
          </div>
          {check.decidedAt && <span className="text-[11px] opacity-75">Concluída {timeAgo(check.decidedAt)}</span>}
        </div>
      )}

      {showForm && (
        <div className="flex flex-col gap-3 rounded-3xl border bg-card p-4 sm:p-5">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-bold leading-tight">
              <ShieldCheck className="size-5 text-primary" /> Verificação de identidade
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              Envie uma imagem do seu documento de identificação e um retrato seu. A análise rápida leva até 5 horas e a
              resposta aparece aqui no painel.
            </p>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <UploadTile
              id={`id-doc-${profile.uid}`}
              label="Documento"
              hint="BI, passaporte ou carta"
              preview={docPreview}
              icon={<FileText className="size-5" />}
              onChange={pickDoc}
            />
            <UploadTile
              id={`id-portrait-${profile.uid}`}
              label="Retrato"
              hint="Selfie de frente, bem iluminada"
              preview={portraitPreview}
              icon={<UserRound className="size-5" />}
              capture="user"
              onChange={pickPortrait}
            />
          </div>

          <ul className="flex flex-col gap-1 text-[11px] leading-relaxed text-muted-foreground">
            <li className="flex items-center gap-1.5">
              <ImageUp className="size-3.5 shrink-0 text-primary" /> Fotografe o documento inteiro, sem reflexos.
            </li>
            <li className="flex items-center gap-1.5">
              <ImageUp className="size-3.5 shrink-0 text-primary" /> No retrato, o rosto deve estar bem visível.
            </li>
          </ul>

          <button
            type="button"
            onClick={submit}
            disabled={busy || !docFile || !portraitFile}
            className="flex h-11 items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-semibold text-background transition hover:bg-foreground/90 active:scale-[0.99] disabled:opacity-40"
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" /> A enviar documentos...
              </>
            ) : (
              'Enviar para análise rápida'
            )}
          </button>
        </div>
      )}
    </section>
  )
}

function PendingProgress({ check, now }: { check: IdentityCheck; now: number }) {
  const total = Math.max(1, check.reviewDueAt - check.createdAt || IDENTITY_REVIEW_MS)
  const elapsed = Math.min(total, Math.max(0, (now || check.createdAt) - check.createdAt))
  const pct = Math.round((elapsed / total) * 100)
  const remaining = check.reviewDueAt - (now || check.createdAt)
  const dueLabel = new Date(check.reviewDueAt).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
        <span className="text-foreground/80">Progresso da análise rápida</span>
        <span className="rounded-full bg-background/80 px-2 py-0.5 tabular-nums text-muted-foreground">
          {remaining > 0 ? `Resposta até ${dueLabel} · faltam ${formatRemaining(remaining)}` : 'Em fase final'}
        </span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-warning/15"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Progresso da análise de identidade"
      >
        <div
          className="h-full rounded-full bg-warning transition-[width] duration-700"
          style={{ width: `${Math.max(6, pct)}%` }}
        />
      </div>
    </div>
  )
}

function AnalysisMessage({ message, when }: { message?: string; when?: number }) {
  if (!message) return null
  return (
    <div className="rounded-2xl border bg-background/80 px-3.5 py-2.5 text-[13px] leading-relaxed">
      <span className="mb-0.5 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="size-3.5 text-primary" /> Resposta da análise
        </span>
        {when && <span className="font-medium normal-case tracking-normal">{timeAgo(when)}</span>}
      </span>
      {message}
    </div>
  )
}

function MiniShot({ src, label, icon }: { src: string; label: string; icon: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2 rounded-2xl border bg-background/80 p-1.5 pr-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={label} className="size-10 rounded-xl object-cover" draggable={false} />
      <span className="flex items-center gap-1 text-[11px] font-semibold text-foreground/80">
        {icon} {label}
      </span>
    </span>
  )
}

function UploadTile({
  id,
  label,
  hint,
  preview,
  icon,
  capture,
  onChange,
}: {
  id: string
  label: string
  hint: string
  preview: string
  icon: React.ReactNode
  capture?: 'user' | 'environment'
  onChange: (file: File | null) => void
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'group relative flex min-h-36 cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl border-2 border-dashed p-3 text-center transition hover:border-primary/60 hover:bg-primary/[0.04] focus-within:ring-2 focus-within:ring-primary/40',
        preview ? 'border-solid border-border p-0' : 'border-border bg-muted/30',
      )}
    >
      <input
        id={id}
        type="file"
        accept="image/*"
        capture={capture}
        className="sr-only"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
      {preview ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt={label} className="absolute inset-0 size-full object-cover" draggable={false} />
          <span className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-foreground/65 px-2.5 py-1.5 text-[11px] font-semibold text-background backdrop-blur-sm">
            <span className="flex items-center gap-1">
              {icon} {label}
            </span>
            <span className="underline">Trocar</span>
          </span>
        </>
      ) : (
        <>
          <span className="flex size-10 items-center justify-center rounded-2xl bg-background text-primary shadow-sm">
            {icon}
          </span>
          <span className="text-[13px] font-bold">{label}</span>
          <span className="text-[11px] leading-snug text-muted-foreground">{hint}</span>
        </>
      )}
    </label>
  )
}

/** Full-screen gate shown instead of the app while an account is suspended. */
export function SuspendedScreen({ profile }: { profile: UserProfile }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-4 px-4 py-6">
      <header className="flex flex-col items-start gap-3 rounded-3xl border border-destructive/30 bg-destructive/[0.06] p-5">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-destructive/12 text-destructive">
          <ShieldAlert className="size-6" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold leading-tight">Conta suspensa</h1>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            A conta <span className="font-semibold text-foreground">@{profile.username}</span> foi suspensa pela
            administração da WorldChat
            {profile.suspendedAt ? ` em ${formatDate(profile.suspendedAt)}` : ''}.
          </p>
        </div>
        {profile.suspendedReason && (
          <p className="w-full rounded-2xl border bg-background/80 px-3.5 py-2.5 text-[13px] leading-relaxed">
            <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Motivo
            </span>
            {profile.suspendedReason}
          </p>
        )}
        <p className="text-xs leading-relaxed text-muted-foreground">
          Para recuperar a conta, envie uma imagem do documento e um retrato. A análise rápida leva até 5 horas e a
          resposta — se desbanimos e ativamos a conta — aparece aqui e nas notificações.
        </p>
      </header>

      <IdentityCheckPanel profile={profile} />

      <button
        type="button"
        onClick={() => logout().catch(() => {})}
        className="mx-auto rounded-full px-4 py-2 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        Terminar sessão
      </button>
    </main>
  )
}
