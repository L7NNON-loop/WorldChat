'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Link2, Lock, MailCheck, Send, ShieldCheck } from 'lucide-react'
import { Logo } from '@/components/eco/logo'
import { Spinner } from '@/components/eco/modal'
import { supabaseConfigured } from '@/lib/config'
import { getSupabase } from '@/lib/supabase/client'

type Phase = 'checking' | 'confirm' | 'form' | 'done' | 'link'

const field =
  'h-12 w-full rounded-xl border bg-muted/50 pl-11 pr-11 text-[15px] outline-none transition placeholder:text-muted-foreground focus:border-foreground focus:bg-background'

function readableLinkError(): string {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const query = new URLSearchParams(window.location.search)
  const code = hash.get('error_code') || query.get('error_code') || hash.get('error') || query.get('error')
  if (!code) return ''
  if (/expired|otp_expired/i.test(code) || hash.get('error_description')?.toLowerCase().includes('expired')) {
    return 'Esta ligação de recuperação expirou ou já foi usada. Peça um novo link para continuar.'
  }
  return 'Não foi possível confirmar esta ligação. Peça um novo link de recuperação.'
}

export default function ResetPasswordPage() {
  const [phase, setPhase] = useState<Phase>('checking')
  const [pendingLink, setPendingLink] = useState<{ tokenHash: string; type: 'recovery' | 'magiclink' } | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [applied, setApplied] = useState(false)
  const [resendValue, setResendValue] = useState('')
  const [resending, setResending] = useState(false)
  const [resendSentTo, setResendSentTo] = useState('')
  const [resendError, setResendError] = useState('')

  useEffect(() => {
    try {
      setResendValue(sessionStorage.getItem('wc-reset-identifier') ?? '')
    } catch {
      /* storage can be unavailable in private mode */
    }
    if (!supabaseConfigured) {
      setError('O serviço de contas não está configurado neste momento.')
      setPhase('link')
      return
    }

    const supabase = getSupabase()
    let active = true
    let settled = false

    const enterForm = (nextEmail?: string | null, done = false) => {
      if (!active || settled) return
      settled = true
      setEmail(nextEmail ?? '')
      setError('')
      setApplied(done)
      setPhase(done ? 'done' : 'form')
    }

    const handleSession = (session: { access_token?: string; user?: { email?: string | null } } | null) => {
      if (!active || settled) return
      const nextEmail = session?.user?.email ?? ''
      const token = session?.access_token
      if (!token) return enterForm(nextEmail)
      settled = true
      void fetch('/api/auth/help-reset/apply', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(async (res) => {
          const data = (await res.json().catch(() => ({}))) as { applied?: boolean }
          if (!active) return
          setEmail(nextEmail)
          setError('')
          setApplied(Boolean(res.ok && data.applied))
          setPhase(res.ok && data.applied ? 'done' : 'form')
        })
        .catch(() => {
          if (!active) return
          setEmail(nextEmail)
          setError('')
          setPhase('form')
        })
    }

    const fallBackToLink = () => {
      if (!active || settled) return
      settled = true
      setPhase('link')
    }

    const linkError = readableLinkError()
    if (linkError) {
      setError(linkError)
      setPhase('link')
      settled = true
      window.history.replaceState(null, '', '/redefinir')
      return
    }

    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const query = new URLSearchParams(window.location.search)
    const tokenHash = query.get('token_hash')
    const otpType = query.get('type')
    const code = query.get('code')

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        handleSession(session)
      }
    })

    // Tokens are single-use; keep them out of the address bar and history once consumed.
    const cleanupUrl = window.setTimeout(() => {
      if (active && (hash.has('access_token') || query.has('code') || query.has('token_hash'))) {
        window.history.replaceState(null, '', '/redefinir')
      }
    }, 900)

    // Our recovery links carry a token_hash. Wait for a real tap before using the single-use
    // token, so an email scanner that opens the page cannot consume the link before the person does.
    const otpKind = otpType === 'recovery' ? 'recovery' : otpType === 'magiclink' ? 'magiclink' : null
    if (tokenHash && otpKind) {
      settled = true
      setPendingLink({ tokenHash, type: otpKind })
      setPhase('confirm')
      return () => {
        active = false
        window.clearTimeout(cleanupUrl)
        subscription.subscription.unsubscribe()
      }
    }

    async function detect() {
      try {
        if (code) {
          const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
          if (!exchangeError && data.session) return handleSession(data.session)
        }
        if (hash.get('access_token') && hash.get('refresh_token')) {
          const { data, error: sessionError } = await supabase.auth.setSession({
            access_token: hash.get('access_token') ?? '',
            refresh_token: hash.get('refresh_token') ?? '',
          })
          if (!sessionError && data.session) return handleSession(data.session)
        }
        const { data } = await supabase.auth.getSession()
        if (data.session) return handleSession(data.session)
      } catch {
        /* fall through to the "open the email link" screen */
      }
      // Give the auth client a moment to parse tokens from the URL hash before giving up.
      window.setTimeout(fallBackToLink, 1200)
    }

    void detect()

    return () => {
      active = false
      window.clearTimeout(cleanupUrl)
      subscription.subscription.unsubscribe()
    }
  }, [])

  async function confirmLink() {
    if (!pendingLink || busy) return
    setBusy(true)
    setError('')
    try {
      const { data, error: otpError } = await getSupabase().auth.verifyOtp({
        token_hash: pendingLink.tokenHash,
        type: pendingLink.type,
      })
      if (otpError || !data.session) {
        throw new Error('Esta ligação de recuperação expirou ou já foi usada. Peça um novo link para continuar.')
      }
      window.history.replaceState(null, '', '/redefinir')
      setEmail(data.session.user?.email ?? '')
      const token = data.session.access_token
      if (token) {
        try {
          const res = await fetch('/api/auth/help-reset/apply', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
          })
          const body = (await res.json().catch(() => ({}))) as { applied?: boolean }
          if (res.ok && body.applied) {
            setApplied(true)
            setPhase('done')
            return
          }
        } catch {
          /* the person can still choose a new password below */
        }
      }
      setPhase('form')
    } catch (err) {
      setError((err as Error)?.message || 'Não foi possível confirmar esta ligação. Peça um novo link.')
      setPhase('link')
    } finally {
      setBusy(false)
    }
  }

  async function resendLink(e: FormEvent) {
    e.preventDefault()
    if (resending) return
    const identifier = resendValue.trim()
    if (!identifier) return setResendError('Escreva o seu email ou nome de utilizador.')
    setResending(true)
    setResendError('')
    try {
      const res = await fetch('/api/auth/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      })
      const data = (await res.json().catch(() => ({}))) as { email?: string; message?: string }
      if (!res.ok) throw new Error(data.message || 'Não foi possível enviar um novo link.')
      try {
        sessionStorage.setItem('wc-reset-identifier', identifier)
      } catch {
        /* ignore */
      }
      setResendSentTo(data.email || identifier)
      setError('')
    } catch (err) {
      setResendError((err as Error)?.message || 'Não foi possível enviar um novo link.')
    } finally {
      setResending(false)
    }
  }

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
    <main className="flex min-h-dvh items-center justify-center px-4 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <div className="flex w-full max-w-sm flex-col gap-4">
        <div className="flex items-center justify-between">
          <Logo />
          <Link href="/" className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" aria-hidden /> Voltar
          </Link>
        </div>

        <section className="flex flex-col gap-3 rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
          {phase === 'checking' && (
            <div className="flex flex-col items-center gap-3 py-10 text-center" role="status">
              <Spinner className="size-6 text-primary" />
              <p className="text-sm text-muted-foreground">A verificar a ligação...</p>
            </div>
          )}

          {phase === 'confirm' && (
            <div className="flex flex-col gap-3 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ShieldCheck className="size-6" aria-hidden />
              </span>
              <h1 className="font-display text-xl font-bold leading-tight text-balance">Confirmar ligação de recuperação</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Toque no botão para confirmar que foi você quem pediu a nova palavra-passe. A ligação funciona uma única
                vez e expira em pouco tempo.
              </p>
              <button
                type="button"
                onClick={confirmLink}
                disabled={busy}
                className="mt-1 flex h-12 items-center justify-center gap-2 rounded-full bg-foreground text-sm font-semibold text-background transition hover:bg-foreground/90 disabled:opacity-60"
              >
                {busy ? <Spinner className="size-4" /> : 'Continuar para nova palavra-passe'}
              </button>
              <Link href="/entrar" className="text-xs font-semibold text-muted-foreground hover:underline">
                Voltar ao início de sessão
              </Link>
            </div>
          )}

          {phase === 'link' && (
            <div className="flex flex-col gap-3 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                {error ? <Link2 className="size-6" aria-hidden /> : <MailCheck className="size-6" aria-hidden />}
              </span>
              <h1 className="font-display text-xl font-bold leading-tight text-balance">
                {error ? 'Ligação inválida ou expirada' : 'Abra a ligação enviada por email'}
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {error ||
                  'Para definir uma nova palavra-passe, abra a ligação de recuperação que enviámos para o seu email. A ligação funciona uma única vez e expira em pouco tempo.'}
              </p>
              {resendSentTo && (
                <p role="status" className="rounded-2xl bg-primary/10 px-3.5 py-3 text-xs font-medium leading-relaxed text-primary">
                  Enviámos um novo link de recuperação para <strong className="break-all">{resendSentTo}</strong>. Abra o email
                  e toque na ligação para continuar.
                </p>
              )}
              <form onSubmit={resendLink} className="mt-1 flex flex-col gap-2 text-left">
                <label className="text-xs font-semibold" htmlFor="resend-identifier">
                  Email ou nome de utilizador
                </label>
                <input
                  id="resend-identifier"
                  className="h-11 w-full rounded-xl border bg-muted/50 px-3.5 text-sm outline-none transition placeholder:text-muted-foreground focus:border-foreground focus:bg-background"
                  placeholder="o.seu@email.com"
                  value={resendValue}
                  onChange={(e) => setResendValue(e.target.value)}
                  autoComplete="username"
                />
                {resendError && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {resendError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={resending}
                  className="flex h-11 items-center justify-center gap-2 rounded-full bg-foreground text-sm font-semibold text-background transition hover:bg-foreground/90 disabled:opacity-60"
                >
                  {resending ? <Spinner className="size-4" /> : <Send className="size-4" aria-hidden />}
                  {resendSentTo ? 'Enviar novamente' : 'Enviar novo link'}
                </button>
              </form>
              <Link href="/entrar" className="text-xs font-semibold text-primary hover:underline">
                Voltar ao início de sessão
              </Link>
              <Link href="/" className="text-xs font-semibold text-muted-foreground hover:underline">
                Voltar ao início
              </Link>
            </div>
          )}

          {phase === 'form' && (
            <form onSubmit={savePassword} className="flex flex-col gap-3">
              <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ShieldCheck className="size-6" aria-hidden />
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
                <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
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
                  {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">Use pelo menos 6 caracteres, de preferência letras, números e símbolos.</p>

              <div className="relative">
                <label className="sr-only" htmlFor="confirm-password">
                  Confirmar palavra-passe
                </label>
                <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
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
                <CheckCircle2 className="size-6" aria-hidden />
              </span>
              <h1 className="font-display text-xl font-bold leading-tight text-balance">Palavra-passe atualizada</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {applied
                  ? 'A palavra-passe que escolheu na ajuda de início de sessão já está ativa. A sessão ficou iniciada neste dispositivo — pode entrar diretamente.'
                  : 'A sua palavra-passe foi alterada com sucesso e a sessão ficou iniciada neste dispositivo.'}
              </p>
              <Link
                href="/"
                className="mx-auto mt-2 flex h-11 items-center justify-center rounded-full bg-foreground px-6 text-sm font-semibold text-background transition hover:bg-foreground/90"
              >
                Abrir a WorldChat
              </Link>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
