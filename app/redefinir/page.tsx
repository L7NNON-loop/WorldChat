'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, MailCheck, ShieldCheck } from 'lucide-react'
import { Logo } from '@/components/eco/logo'
import { Spinner } from '@/components/eco/modal'
import { supabaseConfigured } from '@/lib/config'
import { getSupabase } from '@/lib/supabase/client'

type Phase = 'checking' | 'form' | 'done' | 'link'

const field =
  'h-12 w-full rounded-xl border bg-muted/50 pl-11 pr-11 text-[15px] outline-none transition placeholder:text-muted-foreground focus:border-foreground focus:bg-background'

export default function ResetPasswordPage() {
  const [phase, setPhase] = useState<Phase>('checking')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!supabaseConfigured) {
      setError('O serviço de contas não está configurado neste momento.')
      setPhase('link')
      return
    }
    const supabase = getSupabase()
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      if (data.session) {
        setEmail(data.session.user.email ?? '')
        setPhase('form')
      } else {
        setPhase('link')
      }
    })
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      if (event === 'PASSWORD_RECOVERY' || (session && event === 'SIGNED_IN')) {
        setEmail(session?.user.email ?? '')
        setPhase('form')
      }
    })
    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  async function savePassword(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (password.length < 6) return setError('A nova palavra-passe deve ter pelo menos 6 caracteres.')
    if (password !== confirm) return setError('As palavras-passe não coincidem.')
    setBusy(true)
    setError('')
    try {
      const { error: updateError } = await getSupabase().auth.updateUser({ password })
      if (updateError) throw new Error('A ligação expirou. Peça um novo email de recuperação.')
      setPhase('done')
    } catch (err) {
      setError((err as Error)?.message ?? 'Não foi possível atualizar a palavra-passe.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-4">
        <div className="flex items-center justify-between">
          <Logo />
          <Link href="/" className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" /> Voltar
          </Link>
        </div>

        <section className="flex flex-col gap-3 rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
          {phase === 'checking' && (
            <div className="flex flex-col items-center gap-3 py-10 text-center" role="status">
              <Spinner className="size-6 text-primary" />
              <p className="text-sm text-muted-foreground">A verificar a ligação...</p>
            </div>
          )}

          {phase === 'link' && (
            <div className="flex flex-col gap-3 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <MailCheck className="size-6" />
              </span>
              <h1 className="font-display text-xl font-bold leading-tight text-balance">Abra a ligação enviada por email</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Para definir uma nova palavra-passe, abra a ligação de recuperação que enviámos para o seu email. A ligação funciona uma
                única vez e expira em pouco tempo.
              </p>
              {error && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {error}
                </p>
              )}
              <Link
                href="/"
                className="mx-auto mt-2 flex h-11 items-center justify-center rounded-full bg-foreground px-6 text-sm font-semibold text-background transition hover:bg-foreground/90"
              >
                Voltar ao início
              </Link>
            </div>
          )}

          {phase === 'form' && (
            <form onSubmit={savePassword} className="flex flex-col gap-3">
              <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ShieldCheck className="size-6" />
              </span>
              <h1 className="text-center font-display text-xl font-bold leading-tight text-balance">Definir nova palavra-passe</h1>
              <p className="text-center text-sm leading-relaxed text-muted-foreground">
                {email ? (
                  <>
                    Conta confirmada para <strong className="break-all text-foreground">{email}</strong>. Escolha a sua nova
                    palavra-passe.
                  </>
                ) : (
                  'Escolha a sua nova palavra-passe.'
                )}
              </p>

              <div className="relative">
                <label className="sr-only" htmlFor="new-password">
                  Nova palavra-passe
                </label>
                <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="new-password"
                  required
                  minLength={6}
                  type={show ? 'text' : 'password'}
                  className={field}
                  placeholder="Nova palavra-passe"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground"
                  aria-label={show ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>

              <div className="relative">
                <label className="sr-only" htmlFor="confirm-password">
                  Confirmar palavra-passe
                </label>
                <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="confirm-password"
                  required
                  minLength={6}
                  type={show ? 'text' : 'password'}
                  className={field}
                  placeholder="Confirmar palavra-passe"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  aria-invalid={confirm.length > 0 && confirm !== password}
                />
              </div>
              {confirm.length > 0 && confirm !== password && (
                <p className="text-xs font-medium text-destructive">As palavras-passe não coincidem.</p>
              )}
              {error && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="mt-2 flex h-12 items-center justify-center gap-2 rounded-full bg-foreground text-sm font-semibold text-background transition hover:bg-foreground/90 disabled:opacity-60"
              >
                {busy ? <Spinner className="size-4" /> : 'Guardar palavra-passe'}
              </button>
            </form>
          )}

          {phase === 'done' && (
            <div className="flex flex-col gap-3 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <CheckCircle2 className="size-6" />
              </span>
              <h1 className="font-display text-xl font-bold leading-tight text-balance">Palavra-passe atualizada</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                A sua palavra-passe foi alterada com sucesso. Já pode entrar na sua conta WorldChat.
              </p>
              <Link
                href="/"
                className="mx-auto mt-2 flex h-11 items-center justify-center rounded-full bg-foreground px-6 text-sm font-semibold text-background transition hover:bg-foreground/90"
              >
                Entrar na WorldChat
              </Link>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
