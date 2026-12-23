'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  ArrowRight,
  Eye,
  EyeOff,
  Gift,
  Lock,
  Mail,
  MessagesSquare,
  Sparkles,
  UserRound,
  Wallet,
} from 'lucide-react'
import { loginWithIdentifier, registerAccount, resetPassword } from '@/lib/api'
import { authErrorMessage } from '@/lib/auth-errors'
import { ELIGIBLE_VIEWS, POST_REWARD_MT, REFERRAL_BONUS_MT } from '@/lib/constants'
import { supabaseConfigured } from '@/lib/config'
import { DevCredit } from './dev-credit'
import { Logo } from './logo'
import { Spinner } from './modal'
import { ThemeQuickToggle } from './theme-toggle'

const field =
  'h-12 w-full rounded-xl border bg-muted/50 pl-11 pr-11 text-[15px] outline-none transition focus:border-foreground focus:bg-background'

const SHOTS = [
  { src: '/onboard-1.webp', alt: 'Publicações e histórias na WorldChat' },
  { src: '/onboard-2.webp', alt: 'Criadores de conteúdo a ganhar na WorldChat' },
  { src: '/onboard-3.webp', alt: 'Mensagens privadas e grupos na WorldChat' },
]

const HIGHLIGHTS = [
  {
    icon: Wallet,
    title: 'Torne-se criador de conteúdos',
    text: `Ganhe ${POST_REWARD_MT} MT por cada publicação que atingir ${ELIGIBLE_VIEWS} visualizações.`,
  },
  {
    icon: Gift,
    title: `Convide amigos e ganhe ${REFERRAL_BONUS_MT} MT`,
    text: `Receba ${REFERRAL_BONUS_MT} MT na sua conta por cada novo utilizador que se registar com o seu convite.`,
  },
  {
    icon: MessagesSquare,
    title: 'Converse com quem importa',
    text: 'Mensagens privadas, grupos, histórias e reels reunidos numa só aplicação.',
  },
] as const

export function AuthScreen({ invitedBy }: { invitedBy?: string | null }) {
  const [mode, setMode] = useState<'login' | 'register'>(invitedBy ? 'register' : 'login')
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)
  const [form, setForm] = useState({ identifier: '', email: '', password: '', confirm: '', terms: false })
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabaseConfigured) return toast.error('O serviço de contas ainda não está configurado.')
    if (mode === 'login') {
      if (!form.identifier.trim()) return toast.error('Escreva o seu email ou nome de utilizador.')
    } else {
      if (form.password.length < 6) return toast.error('A palavra-passe deve ter pelo menos 6 caracteres.')
      if (form.password !== form.confirm) return toast.error('As palavras-passe não coincidem.')
      if (!form.terms) return toast.error('Aceite os Termos e Condições para continuar.')
    }
    setBusy(true)
    try {
      if (mode === 'login') await loginWithIdentifier(form.identifier, form.password)
      else await registerAccount({ email: form.email, password: form.password, invitedBy })
    } catch (err) {
      toast.error(authErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function forgot() {
    const identifier = mode === 'login' ? form.identifier : form.email
    if (!identifier.trim()) return toast.error('Escreva o seu email ou nome de utilizador primeiro.')
    try {
      const email = await resetPassword(identifier)
      toast.success(`Enviámos um link de recuperação para ${email}.`)
    } catch (err) {
      toast.error(authErrorMessage(err))
    }
  }

  function switchMode() {
    const next = mode === 'login' ? 'register' : 'login'
    setMode(next)
    setForm({
      identifier: next === 'login' ? form.identifier || form.email : '',
      email: next === 'register' ? form.email || (form.identifier.includes('@') ? form.identifier : '') : '',
      password: '',
      confirm: '',
      terms: false,
    })
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-4 pb-6 pt-3 sm:px-6 md:px-8">
      <header className="flex items-center justify-between gap-3 py-2">
        <Logo />
        <ThemeQuickToggle />
      </header>

      <div className="grid flex-1 items-start gap-8 py-4 md:grid-cols-[1.05fr_0.95fr] md:items-center md:gap-12 md:py-8">
        <section aria-labelledby="auth-hero-title" className="flex flex-col gap-5">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
            <Sparkles className="size-3.5" aria-hidden /> A rede social moçambicana
          </span>
          <h1
            id="auth-hero-title"
            className="font-display text-[2rem] font-bold leading-[1.05] tracking-tight text-balance sm:text-5xl"
          >
            Conecte-se com <span className="text-primary">milhões de pessoas</span>
          </h1>
          <p className="max-w-md text-pretty text-[15px] leading-relaxed text-muted-foreground">
            Partilhe fotos, vídeos e textos, converse em privado ou em grupo e transforme o que publica em dinheiro.
          </p>

          <div className="flex gap-2.5 sm:gap-3">
            {SHOTS.map((shot, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={shot.src}
                src={shot.src}
                alt={shot.alt}
                width={480}
                height={640}
                loading={i === 0 ? 'eager' : 'lazy'}
                decoding="async"
                className="aspect-[3/4] w-[30%] max-w-[148px] rounded-2xl object-cover shadow-md shadow-foreground/10 sm:w-32"
                style={{ transform: `rotate(${(i - 1) * 2.5}deg)` }}
              />
            ))}
          </div>

          <ul className="grid gap-2.5 sm:grid-cols-3">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex flex-col gap-1.5 rounded-2xl border bg-card p-3.5">
                <span className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-4" aria-hidden />
                </span>
                <h2 className="text-[13px] font-bold leading-snug text-balance">{title}</h2>
                <p className="text-xs leading-relaxed text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="auth-form-title" className="mx-auto flex w-full max-w-sm flex-col gap-3 md:mx-0">
          <form onSubmit={submit} className="flex flex-col gap-3 rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
            {mode === 'register' && (
              <span className="mx-auto mb-1 rounded-full bg-muted px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Passo 1 de 2 · Conta
              </span>
            )}
            <h2 id="auth-form-title" className="mb-1 text-center font-display text-2xl font-bold tracking-tight text-balance">
              {mode === 'login' ? 'Entrar na sua conta' : 'Criar conta WorldChat'}
            </h2>
            <p className="mb-2 text-center text-sm leading-relaxed text-muted-foreground">
              {mode === 'login'
                ? 'Aceda às suas conversas, publicações e carteira.'
                : 'Crie a conta agora. A seguir configuramos o seu perfil, passo a passo.'}
            </p>
            {invitedBy && mode === 'register' && (
              <p className="rounded-xl bg-primary/10 px-3 py-2 text-center text-xs font-medium text-primary">
                Foi convidado por um amigo — ganhe {REFERRAL_BONUS_MT} MT de bónus
              </p>
            )}

            {mode === 'login' ? (
              <div className="relative">
                <label className="sr-only" htmlFor="identifier">
                  Email ou nome de utilizador
                </label>
                <UserRound className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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
                <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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

            <div className="relative">
              <label className="sr-only" htmlFor="password">
                Palavra-passe
              </label>
              <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="password"
                required
                minLength={6}
                type={show ? 'text' : 'password'}
                className={field}
                placeholder="Palavra-passe"
                value={form.password}
                onChange={(e) => set('password', e.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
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

            {mode === 'register' && (
              <>
                <div className="relative">
                  <label className="sr-only" htmlFor="confirm">
                    Confirmar palavra-passe
                  </label>
                  <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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
                  <p className="text-xs font-medium text-destructive">As palavras-passe não coincidem.</p>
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
              disabled={busy}
              className="mt-2 flex h-12 items-center justify-center gap-2 rounded-full bg-foreground text-sm font-semibold text-background shadow-lg shadow-foreground/10 transition hover:bg-foreground/90 active:scale-[0.99] disabled:opacity-60"
            >
              {busy ? <Spinner className="size-4" /> : mode === 'login' ? 'Entrar' : 'Continuar'}
              {!busy && <ArrowRight className="size-4" />}
            </button>
            {mode === 'login' && (
              <button type="button" onClick={forgot} className="text-center text-xs font-medium text-primary">
                Esqueceu-se da palavra-passe?
              </button>
            )}
          </form>
          <p className="rounded-2xl border bg-card p-4 text-center text-sm">
            {mode === 'login' ? 'Não tem conta? ' : 'Já tem conta? '}
            <button onClick={switchMode} className="font-semibold text-primary">
              {mode === 'login' ? 'Registe-se' : 'Entrar'}
            </button>
          </p>
        </section>
      </div>

      <footer className="mt-auto flex flex-col gap-1.5 border-t pt-4">
        <DevCredit />
        <p className="text-center text-[10px] text-muted-foreground">© 2026 WorldChat · Moçambique</p>
      </footer>
    </main>
  )
}
