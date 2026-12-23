'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react'
import { Logo } from '@/components/eco/logo'
import { Spinner } from '@/components/eco/modal'

type Phase = 'checking' | 'confirm' | 'busy' | 'done' | 'error'

export default function ApprovePasswordResetPage() {
  const [phase, setPhase] = useState<Phase>('checking')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get('t') ?? ''
    setToken(value)
    if (!value) {
      setError('Esta ligação de aprovação está incompleta. Peça ajuda novamente no ecrã de início de sessão.')
      setPhase('error')
      return
    }
    setPhase('confirm')
  }, [])

  async function approve() {
    if (phase === 'busy') return
    setPhase('busy')
    setError('')
    try {
      const res = await fetch('/api/auth/help-reset/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const data = (await res.json().catch(() => ({}))) as { email?: string; message?: string }
      if (!res.ok) throw new Error(data.message || 'Não foi possível aprovar o pedido.')
      setEmail(data.email ?? '')
      setPhase('done')
    } catch (err) {
      setError((err as Error)?.message || 'Não foi possível aprovar o pedido.')
      setPhase('error')
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <div className="flex w-full max-w-sm flex-col gap-4">
        <div className="flex items-center justify-between">
          <Logo />
          <Link href="/entrar" className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" aria-hidden /> Voltar
          </Link>
        </div>

        <section className="flex flex-col gap-3 rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
          {phase === 'checking' && (
            <div className="flex flex-col items-center gap-3 py-10 text-center" role="status">
              <Spinner className="size-6 text-primary" />
              <p className="text-sm text-muted-foreground">A verificar o pedido...</p>
            </div>
          )}

          {phase === 'confirm' && (
            <div className="flex flex-col gap-3 text-center">
              <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ShieldCheck className="size-7" aria-hidden />
              </span>
              <h1 className="font-display text-xl font-bold leading-tight text-balance">Aprovar nova palavra-passe</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Alguém pediu para alterar a palavra-passe desta conta WorldChat a partir do ecrã de início de sessão.
                Se foi você, confirme para aplicar a nova palavra-passe. Se não foi, feche esta página — a sua
                palavra-passe atual continua igual.
              </p>
              <button
                type="button"
                onClick={approve}
                className="mt-2 flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-[0.99]"
              >
                Sim, aprovar nova palavra-passe
              </button>
              <Link href="/entrar" className="text-xs font-semibold text-muted-foreground hover:text-foreground">
                Não fui eu — ignorar
              </Link>
            </div>
          )}

          {phase === 'busy' && (
            <div className="flex flex-col items-center gap-3 py-10 text-center" role="status">
              <Spinner className="size-6 text-primary" />
              <p className="text-sm text-muted-foreground">A aplicar a nova palavra-passe...</p>
            </div>
          )}

          {phase === 'done' && (
            <div className="flex flex-col gap-3 text-center">
              <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                <CheckCircle2 className="size-7" aria-hidden />
              </span>
              <h1 className="font-display text-xl font-bold leading-tight text-balance">Palavra-passe atualizada</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                A nova palavra-passe {email ? <>de <strong className="break-all text-foreground">{email}</strong> </> : null}
                já está ativa. Já pode iniciar sessão na WorldChat.
              </p>
              <Link
                href="/entrar"
                className="mx-auto mt-2 flex h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition hover:bg-primary/90"
              >
                Ir para iniciar sessão
              </Link>
            </div>
          )}

          {phase === 'error' && (
            <div className="flex flex-col gap-3 text-center">
              <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <ShieldAlert className="size-7" aria-hidden />
              </span>
              <h1 className="font-display text-xl font-bold leading-tight text-balance">Pedido não aplicado</h1>
              <p role="alert" className="text-sm leading-relaxed text-muted-foreground">
                {error}
              </p>
              <Link
                href="/entrar"
                className="mx-auto mt-2 flex h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition hover:bg-primary/90"
              >
                Voltar a iniciar sessão
              </Link>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
