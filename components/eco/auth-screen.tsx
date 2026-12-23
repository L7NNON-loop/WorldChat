'use client'

import Link from 'next/link'
import { ArrowRight, Gift, LogIn, MessagesSquare, Sparkles, UserPlus, Wallet } from 'lucide-react'
import { ELIGIBLE_VIEWS, POST_REWARD_MT, REFERRAL_BONUS_MT } from '@/lib/constants'
import { DevCredit } from './dev-credit'
import { Logo } from './logo'
import { ThemeQuickToggle } from './theme-toggle'

const SHOTS = [
  { src: '/onboard-1.webp', alt: 'Publicações e histórias na WorldChat' },
  { src: '/onboard-2.webp', alt: 'Criadores de conteúdo a ganhar na WorldChat' },
  { src: '/onboard-3.webp', alt: 'Mensagens privadas e grupos na WorldChat' },
]

const HIGHLIGHTS = [
  {
    icon: Wallet,
    title: 'Torne-se criador de conteúdos',
    text: `Ganhe ${POST_REWARD_MT} MT a cada ${ELIGIBLE_VIEWS} visualizações das suas publicações e +1 MT por cada reel que assistir até ao fim.`,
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
  const refQuery = invitedBy ? `?ref=${encodeURIComponent(invitedBy)}` : ''

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-4 pb-6 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 md:px-8">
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
            className="font-display text-[2.1rem] font-bold leading-[1.04] tracking-tight text-balance sm:text-5xl"
          >
            Conecte-se com <span className="text-primary">milhões de pessoas</span>
          </h1>
          <p className="max-w-md text-pretty text-[15px] leading-relaxed text-muted-foreground">
            Partilhe fotos, vídeos e textos, converse em privado ou em grupo e transforme o que publica em dinheiro.
          </p>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
            <Link
              href={`/registar${refQuery}`}
              className="flex h-13 items-center justify-center gap-2 rounded-full brand-gradient px-7 text-[15px] font-bold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-105 active:scale-[0.99]"
            >
              <UserPlus className="size-[18px]" aria-hidden /> Criar conta
            </Link>
            <Link
              href={`/entrar${refQuery}`}
              className="flex h-13 items-center justify-center gap-2 rounded-full border-2 border-foreground/15 bg-card px-7 text-[15px] font-bold text-foreground transition hover:border-foreground/35 hover:bg-muted active:scale-[0.99]"
            >
              Iniciar sessão <LogIn className="size-[18px]" aria-hidden />
            </Link>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            É gratuito e leva menos de um minuto. <ArrowRight className="size-3.5" aria-hidden />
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
        </section>

        <section aria-label="Vantagens da WorldChat" className="flex flex-col gap-3">
          <ul className="grid gap-2.5">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3 rounded-2xl border bg-card p-4 shadow-sm">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold leading-snug text-balance">{title}</h2>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="rounded-2xl border bg-muted/50 p-4">
            <p className="text-sm font-semibold text-balance">Já tem conta WorldChat?</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              Entre com a sua palavra-passe ou com o código de acesso rápido da sua aplicação de autenticação.
            </p>
            <Link
              href={`/entrar${refQuery}`}
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            >
              Iniciar sessão <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>
      </div>

      <footer className="mt-auto flex flex-col gap-1.5 border-t pt-4">
        <DevCredit />
        <p className="text-center text-[10px] text-muted-foreground">© 2026 WorldChat · Moçambique</p>
      </footer>
    </main>
  )
}
