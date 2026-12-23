'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Lock,
  Mail,
  MessagesSquare,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wallet,
} from 'lucide-react'
import { loginWithCode, loginWithIdentifier, registerAccount, resetPassword } from '@/lib/api'
import { authErrorMessage } from '@/lib/auth-errors'
import { useAuth } from '@/lib/auth-context'
import { ELIGIBLE_VIEWS, POST_REWARD_MT, REFERRAL_BONUS_MT } from '@/lib/constants'
import { supabaseConfigured } from '@/lib/config'
import { DevCredit } from './dev-credit'
import { Logo } from './logo'
import { Spinner } from './modal'
import { ThemeQuickToggle } from './theme-toggle'

const field =
  'h-12 w-full rounded-xl border bg-muted/50 pl-11 pr-11 text-[15px] outline-none transition focus:border-foreground focus:bg-background'

const PERKS = [
  { icon: Wallet, text: `Ganhe ${POST_REWARD_MT} MT por publicação com ${ELIGIBLE_VIEWS}+ visualizações` },
  { icon: Gift, text: `Receba ${REFERRAL_BONUS_MT} MT por cada amigo que convidar` },
  { icon: MessagesSquare, text: 'Mensagens, grupos, histórias e reels num só lugar' },
] as const

export function AuthForm({
  mode,
  invitedBy,
  next = '/',
}: {
  mode: 'login' | 'register'
  invitedBy?: string | null
  next?: string
}) {
  const router = useRouter()
  const { user, loading } = useAuth()
  const [method, setMethod] = useState<'password' | 'code'>('password')
  const [busy, setBusy] = useState(false)
  const [forgotBusy, setForgotBusy] = useState(false)
  const [show, setShow] = useState(false)
  const [form, setForm] = useState({ identifier: '', email: '', password: '', confirm: '', terms: false, code: '' })
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }))
  const isLogin = mode === 'login'
  const useCode = isLogin && method === 'code'

  const query = new URLSearchParams()
  if (invitedBy) query.set('ref', invitedBy)
  if (next !== '/') query.set('next', next)
  const withQuery = (path: string) => (query.toString() ? `${path}?${query.toString()}` : path)

  useEffect(() => {
    if (!loading && user) router.replace(next)
  }, [loading, user, next, router])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!supabaseConfigured) return toast.error('O serviço de contas ainda não está configurado.')

    if (useCode) {
      if (!form.identifier.trim()) return toast.error('Escreva o seu email ou nome de utilizador.')
      if (form.code.replace(/\D/g, '').length !== 6) return toast.error('Introduza o código de 6 dígitos.')
    } else if (isLogin) {
      if (!form.identifier.trim()) return toast.error('Escreva o seu email ou nome de utilizador.')
      if (!form.password) return toast.error('Escreva a sua palavra-passe.')
    } else {
      if (!form.email.trim()) return toast.error('Escreva o seu email.')
      if (form.password.length < 6) return toast.error('A palavra-passe deve ter pelo menos 6 caracteres.')
      if (form.password !== form.confirm) return toast.error('As palavras-passe não coincidem.')
      if (!form.terms) return toast.error('Aceite os Termos e Condições para continuar.')
    }

    setBusy(true)
    try {
      if (useCode) await loginWithCode(form.identifier, form.code)
      else if (isLogin) await loginWithIdentifier(form.identifier, form.password)
      else await registerAccount({ email: form.email, password: form.password, invitedBy })
      router.replace(next)
      router.refresh()
    } catch (err) {
      toast.error(authErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function forgot() {
    if (forgotBusy) return
    const identifier = form.identifier
    if (!identifier.trim()) return toast.error('Escreva o seu email ou nome de utilizador primeiro.')
    setForgotBusy(true)
    try {
      const result = await resetPassword(identifier)
      if (result.channel === 'push') {
        toast.success('Enviámos um aviso para o seu dispositivo.', {
          description: 'Abra a notificação WorldChat para definir uma nova palavra-passe. Se não aparecer, verifique também o email.',
        })
      } else {
        toast.success(`Enviámos um link de recuperação para ${result.email}.`, {
          description: 'Abra o link no telemóvel ou no computador para criar uma nova palavra-passe.',
        })
      }
    } catch (err) {
      toast.error(authErrorMessage(err))
    } finally {
      setForgotBusy(false)
    }
  }

  return (
    <main className="flex min-h-dvh flex-col md:grid md:grid-cols-[1.05fr_0.95fr]">
      <aside className="relative hidden overflow-hidden bg-foreground p-10 text-background md:flex md:flex-col md:justify-between xl:p-14">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-primary/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 -left-20 size-80 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative">
          <Link href="/" className="inline-flex" aria-label="WorldChat início">
            <Logo className="text-background" />
          </Link>
        </div>
        <div className="relative flex max-w-md flex-col gap-5 py-10">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-background/20 bg-background/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em]">
            <Sparkles className="size-3.5" aria-hidden /> A rede social moçambicana
          </span>
          <h2 className="font-display text-4xl font-bold leading-[1.05] tracking-tight text-balance xl:text-5xl">
            Conecte-se com milhões de pessoas
          </h2>
          <ul className="flex flex-col gap-3">
            {PERKS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm leading-relaxed text-background/85">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-background/10">
                  <Icon className="size-4" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-background/60">© 2026 WorldChat · Moçambique</p>
      </aside>

      <section className="flex flex-1 flex-col px-4 pb-6 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-8">
        <header className="flex items-center justify-between gap-3 py-2">
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground md:hidden">
            <ArrowLeft className="size-3.5" aria-hidden /> Voltar
          </Link>
          <span className="hidden md:block" />
          <ThemeQuickToggle />
        </header>

        <div className="flex flex-1 flex-col items-center justify-center py-6">
          <div className="flex w-full max-w-sm flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">WorldChat</p>
              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-balance">
                {isLogin ? 'Iniciar sessão' : 'Criar conta'}
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {isLogin
                  ? useCode
                    ? 'Introduza o código de 6 dígitos da sua aplicação de autenticação.'
                    : 'Entre para aceder às conversas, publicações e carteira.'
                  : 'Crie a sua conta gratuita. A seguir configuramos o perfil, passo a passo.'}
              </p>
            </div>

            {invitedBy && !isLogin && (
              <p className="flex items-center gap-2 rounded-xl bg-primary/10 px-3 py-2.5 text-xs font-medium text-primary">
                <Gift className="size-4 shrink-0" aria-hidden /> Foi convidado por um amigo — ganhe {REFERRAL_BONUS_MT} MT de
                bónus.
              </p>
            )}

            <form onSubmit={submit} className="flex flex-col gap-3 rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
              {isLogin ? (
                <div className="relative">
                  <label className="sr-only" htmlFor="identifier">
                    Email ou nome de utilizador
                  </label>
                  <UserRound className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input
                    id="identifier"
                    required
                    type="text"
                    className={field}
                    placeholder="Email ou @utilizador"
                    value={form.identifier}
                    onChange={(e) => set('identifier', e.target.value)}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </div>
              ) : (
                <div className="relative">
                  <label className="sr-only" htmlFor="email">
                    Email
                  </label>
                  <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input
                    id="email"
                    required
                    type="email"
                    className={field}
                    placeholder="Email"
                    value={form.email}
                    onChange={(e) => set('email', e.target.value)}
                    autoComplete="email"
                  />
                </div>
              )}

              {useCode ? (
                <>
                  <div className="relative">
                    <label className="sr-only" htmlFor="login-code">
                      Código de acesso de 6 dígitos
                    </label>
                    <KeyRound className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <input
                      id="login-code"
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]*"
                      maxLength={6}
                      className={`${field} pr-4 text-center font-mono text-lg tracking-[0.4em]`}
                      placeholder="000000"
                      value={form.code}
                      onChange={(e) => set('code', e.target.value.replace(/\D/g, '').slice(0, 6))}
                      aria-describedby="login-code-hint"
                    />
                  </div>
                  <p id="login-code-hint" className="text-xs leading-relaxed text-muted-foreground">
                    O código muda a cada 30 segundos. Configure-o em Definições → Segurança → Código de acesso rápido.
                  </p>
                </>
              ) : (
                <div className="relative">
                  <label className="sr-only" htmlFor="password">
                    Palavra-passe
                  </label>
                  <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input
                    id="password"
                    required
                    minLength={6}
                    type={show ? 'text' : 'password'}
                    className={field}
                    placeholder="Palavra-passe"
                    value={form.password}
                    onChange={(e) => set('password', e.target.value)}
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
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
              )}

              {!isLogin && (
                <>
                  <div className="relative">
                    <label className="sr-only" htmlFor="confirm">
                      Confirmar palavra-passe
                    </label>
                    <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <input
                      id="confirm"
                      required
                      minLength={6}
                      type={show ? 'text' : 'password'}
                      className={field}
                      placeholder="Confirmar palavra-passe"
                      value={form.confirm}
                      onChange={(e) => set('confirm', e.target.value)}
                      autoComplete="new-password"
                      aria-invalid={form.confirm.length > 0 && form.confirm !== form.password}
                    />
                  </div>
                  {form.confirm.length > 0 && form.confirm !== form.password && (
                    <p role="alert" className="text-xs font-medium text-destructive">
                      As palavras-passe não coincidem.
                    </p>
                  )}
                  <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={form.terms}
                      onChange={(e) => set('terms', e.target.checked)}
                      className="mt-0.5 accent-[var(--foreground)]"
                    />
                    <span>
                      Li e aceito os{' '}
                      <Link href="/termos" className="font-semibold text-foreground underline" target="_blank">
                        Termos e Condições
                      </Link>
                      .
                    </span>
                  </label>
                </>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-1 flex h-12 items-center justify-center gap-2 rounded-full bg-foreground text-sm font-bold text-background shadow-lg shadow-foreground/10 transition hover:bg-foreground/90 active:scale-[0.99] disabled:opacity-60"
              >
                {busy ? (
                  <Spinner className="size-4" />
                ) : useCode ? (
                  'Entrar com código'
                ) : isLogin ? (
                  'Entrar'
                ) : (
                  'Criar conta'
                )}
                {!busy && <ArrowRight className="size-4" aria-hidden />}
              </button>

              {isLogin && (
                <div className="flex flex-col gap-2 pt-1 text-center">
                  {method === 'password' ? (
                    <>
                      <button
                        type="button"
                        onClick={forgot}
                        disabled={forgotBusy}
                        className="text-xs font-semibold text-primary hover:underline disabled:opacity-60"
                      >
                        {forgotBusy ? 'A enviar link...' : 'Esqueceu-se da palavra-passe?'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMethod('code')
                          set('code', '')
                        }}
                        className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        <ShieldCheck className="size-3.5" aria-hidden /> Entrar com código de acesso
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setMethod('password')}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Prefiro entrar com a palavra-passe
                    </button>
                  )}
                </div>
              )}
            </form>

            <p className="rounded-2xl border bg-card p-4 text-center text-sm">
              {isLogin ? 'Ainda não tem conta? ' : 'Já tem conta? '}
              <Link href={isLogin ? withQuery('/registar') : withQuery('/entrar')} className="font-bold text-primary">
                {isLogin ? 'Criar conta' : 'Iniciar sessão'}
              </Link>
            </p>
          </div>
        </div>

        <footer className="mx-auto flex w-full max-w-sm flex-col gap-1.5 border-t pt-4 md:hidden">
          <DevCredit />
          <p className="text-center text-[10px] text-muted-foreground">© 2026 WorldChat · Moçambique</p>
        </footer>
      </section>
    </main>
  )
}
