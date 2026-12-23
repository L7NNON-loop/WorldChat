'use client'

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Bell,
  Clapperboard,
  Compass,
  Home,
  LifeBuoy,
  Megaphone,
  MessageCircle,
  Plus,
  PlusSquare,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { setComposeDraft } from '@/lib/compose-draft'
import { useConnection } from '@/lib/connection'
import { supabaseConfigured } from '@/lib/config'
import { useNotifications } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import { AssistantLauncher } from './assistant-launcher'
import { AssistantMark } from './assistant-icon'
import { Avatar } from './avatar'
import { AuthScreen } from './auth-screen'
import { DevCredit } from './dev-credit'
import { SuspendedScreen } from './identity-check'
import { Logo, LogoMark, Wordmark } from './logo'
import { NotificationWatcher } from './notification-watcher'
import { Onboarding } from './onboarding'
import { PushSync } from './push-sync'
import { ThemeQuickToggle } from './theme-toggle'

/** 'post' opens the gallery picker first and then the photo composer; story and text go straight to their own screens. */
export type ComposerMode = 'post' | 'story' | 'text'
const ComposerContext = createContext<(mode?: ComposerMode) => void>(() => {})
export const useComposer = () => useContext(ComposerContext)

const NAV = [
  { href: '/', label: 'Início', icon: Home },
  { href: '/explorar', label: 'Explorar', icon: Compass },
  { href: '/assistente', label: 'WorldAI', icon: Sparkles },
  { href: '/reels', label: 'Reels', icon: Clapperboard },
  { href: '/mensagens', label: 'Mensagens', icon: MessageCircle },
  { href: '/notificacoes', label: 'Notificações', icon: Bell },
  { href: '/amigos', label: 'Amigos', icon: Users },
  { href: '/carteira', label: 'Carteira', icon: Wallet },
  { href: '/anuncios', label: 'Anúncios', icon: Megaphone },
  { href: '/suporte', label: 'Suporte', icon: LifeBuoy },
  { href: '/definicoes', label: 'Definições', icon: Settings },
]

function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9px] font-bold leading-none text-accent-foreground">
      {count > 9 ? '9+' : count}
    </span>
  )
}

function BottomLink({
  href,
  label,
  active,
  dark,
  children,
}: {
  href: string
  label: string
  active: boolean
  dark: boolean
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-11 w-13 shrink-0 items-center justify-center rounded-full transition active:scale-95',
        active
          ? dark
            ? 'bg-background/15 text-background'
            : 'bg-primary/10 text-primary'
          : dark
            ? 'text-background/60 hover:bg-background/10 hover:text-background'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      {children}
    </Link>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, profile, isAdmin, loading } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const { unread, unreadMessages } = useNotifications(user?.uid ?? null)
  const [ref, setRef] = useState<string | null>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const ready = Boolean(
    user && profile && !profile.suspended && profile.onboarded !== false && profile.username,
  )

  useEffect(() => {
    setRef(new URLSearchParams(window.location.search).get('ref'))
  }, [])

  // A screen opened directly (for example from a notification) has no previous app entry.
  // Add one on top so Back stays in the app, and send the person home when it reaches the start.
  const deepLinked = useRef(false)
  useEffect(() => {
    if (!ready || pathname === '/' || deepLinked.current) return
    const state = window.history.state
    if (state && typeof state.idx === 'number') return
    deepLinked.current = true
    window.history.pushState({ ...(state ?? {}), idx: 1 }, '')
  }, [ready, pathname])

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      if (!deepLinked.current) return
      if (window.location.pathname === '/') {
        deepLinked.current = false
        return
      }
      if (typeof event.state?.idx !== 'number') {
        deepLinked.current = false
        // Let Next.js finish restoring the popped entry before navigating home.
        window.setTimeout(() => router.replace('/'), 0)
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [router])

  // Tapping a system notification asks the service worker to focus the app; it sends the target URL here.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string } | null
      if (data?.type !== 'WC_NAVIGATE' || !data.url) return
      try {
        const target = new URL(data.url, window.location.origin)
        if (target.origin !== window.location.origin) return
        router.push(`${target.pathname}${target.search}${target.hash}`)
      } catch {
        /* ignore malformed payloads */
      }
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [router])

  if (!supabaseConfigured) return <MissingConfig />
  if (loading) return <BootScreen />
  if (!user || !profile) return <AuthScreen invitedBy={ref} />
  if (profile.onboarded === false || !profile.username) return <Onboarding profile={profile} />
  if (profile.suspended) return <SuspendedScreen profile={profile} />

  const active = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href))
  const immersive =
    pathname.startsWith('/reels') ||
    pathname.startsWith('/criar') ||
    pathname.startsWith('/assistente') ||
    /^\/mensagens\/.+/.test(pathname)
  const openComposer = (mode: ComposerMode = 'post') => {
    // While watching reels, the big plus opens the dedicated reel publishing screen.
    if (mode === 'post' && pathname.startsWith('/reels')) {
      router.push('/criar?tipo=reel')
      return
    }
    if (mode === 'story') {
      router.push('/criar?tipo=story')
      return
    }
    if (mode === 'text') {
      router.push('/criar?tipo=texto')
      return
    }
    galleryInputRef.current?.click()
  }
  const adminHref = `/painel/verifyaccout/${profile.uid}`

  return (
    <ComposerContext.Provider value={openComposer}>
      <NotificationWatcher />
      <PushSync />
      <AssistantLauncher />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const picked = e.target.files?.[0]
          e.target.value = ''
          if (!picked) return
          setComposeDraft(picked)
          router.push('/criar?tipo=foto')
        }}
      />
      <div className="min-h-dvh md:pl-20 xl:pl-64">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-20 flex-col border-r bg-background px-2.5 py-5 md:flex xl:w-64 xl:px-3.5">
          <Link href="/" className="mb-5 px-2 xl:px-3" aria-label="WorldChat início">
            <span className="hidden xl:block">
              <Logo />
            </span>
            <LogoMark className="xl:hidden" />
          </Link>
          <nav className="no-scrollbar flex flex-1 flex-col gap-0.5 overflow-y-auto" aria-label="Principal">
            {NAV.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  'group flex items-center gap-3.5 rounded-xl p-2.5 text-sm transition hover:bg-muted',
                  active(href) && 'font-bold',
                )}
              >
                <span className="relative flex shrink-0 items-center justify-center">
                  {href === '/assistente' ? (
                    <AssistantMark className="size-[22px] rounded-[7px]" iconClassName="size-3.5" />
                  ) : (
                    <Icon className="size-[22px] transition group-hover:scale-105" strokeWidth={active(href) ? 2.5 : 1.8} />
                  )}
                  {href === '/notificacoes' && <CountBadge count={unread} />}
                  {href === '/mensagens' && <CountBadge count={unreadMessages} />}
                </span>
                <span className="hidden xl:inline">{label}</span>
              </Link>
            ))}
            <button
              type="button"
              onClick={() => openComposer('post')}
              className="group flex items-center gap-3.5 rounded-xl p-2.5 text-left text-sm transition hover:bg-muted"
            >
              <PlusSquare className="size-[22px] transition group-hover:scale-105" strokeWidth={1.8} />
              <span className="hidden xl:inline">Criar</span>
            </button>
            <Link href="/perfil" className={cn('flex items-center gap-3.5 rounded-xl p-2.5 text-sm hover:bg-muted', active('/perfil') && 'font-bold')}>
              <Avatar user={profile} size={24} className={cn(active('/perfil') && 'rounded-full ring-2 ring-foreground')} />
              <span className="hidden xl:inline">Perfil</span>
            </Link>
            {isAdmin && (
              <Link href={adminHref} className="flex items-center gap-3.5 rounded-xl p-2.5 text-sm text-primary hover:bg-primary/10">
                <ShieldCheck className="size-[22px]" />
                <span className="hidden xl:inline">Painel admin</span>
              </Link>
            )}
            <div className="mt-auto flex flex-col items-center gap-2 pt-3 xl:items-stretch">
              <div className="flex items-center justify-center gap-2 rounded-xl border bg-card p-1.5 xl:justify-between xl:px-3">
                <span className="hidden text-xs font-semibold text-muted-foreground xl:inline">Aspeto</span>
                <ThemeQuickToggle className="size-8" />
              </div>
              <DevCredit compact className="hidden px-1 xl:flex" />
            </div>
          </nav>
        </aside>

        {!immersive && (
          <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-2 border-b border-border/70 bg-background/90 px-3 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
            <Link href="/" aria-label="WorldChat início" className="min-w-0 shrink">
              <span className="flex items-center gap-1.5">
                <LogoMark className="size-8" />
                <Wordmark className="text-lg leading-none" />
                <span className="sr-only">WorldChat</span>
              </span>
            </Link>
            <div className="flex shrink-0 items-center gap-1">
              {isAdmin && (
                <Link
                  href={adminHref}
                  className="flex size-9 items-center justify-center rounded-full bg-primary/10 text-primary"
                  aria-label="Painel admin"
                >
                  <ShieldCheck className="size-[20px]" />
                </Link>
              )}
              <Link
                href="/assistente"
                className="flex size-9 items-center justify-center rounded-full border border-primary/25 bg-primary/[0.07] shadow-sm transition active:scale-95"
                aria-label="WorldAI · assistente verificada"
              >
                <AssistantMark className="size-8 rounded-full" iconClassName="size-[18px]" />
              </Link>
              <div className="flex items-center gap-0.5 rounded-full border border-border/70 bg-card/80 p-1 shadow-sm">
                <Link
                  href="/carteira"
                  className="flex size-8 items-center justify-center rounded-full text-foreground/80 transition hover:bg-muted hover:text-foreground active:scale-95"
                  aria-label="Carteira"
                >
                  <Wallet className="size-[19px]" />
                </Link>
                <Link
                  href="/notificacoes"
                  className="relative flex size-8 items-center justify-center rounded-full text-foreground/80 transition hover:bg-muted hover:text-foreground active:scale-95"
                  aria-label={unread > 0 ? `Notificações, ${unread} não lidas` : 'Notificações'}
                >
                  <Bell className="size-[19px]" />
                  <CountBadge count={unread} />
                </Link>
                <Link
                  href="/mensagens"
                  className="relative flex size-8 items-center justify-center rounded-full text-foreground/80 transition hover:bg-muted hover:text-foreground active:scale-95"
                  aria-label={unreadMessages > 0 ? `Mensagens, ${unreadMessages} não lidas` : 'Mensagens'}
                >
                  <MessageCircle className="size-[19px]" />
                  <CountBadge count={unreadMessages} />
                </Link>
              </div>
            </div>
          </header>
        )}

        <main className={cn(!immersive && 'pb-28 md:pb-0')}>{children}</main>

        <nav
          aria-label="Navegação inferior"
          className={cn(
            'fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.7rem,env(safe-area-inset-bottom))] md:hidden',
            (pathname.startsWith('/criar') || pathname.startsWith('/assistente') || /^\/mensagens\/.+/.test(pathname)) &&
              'hidden',
          )}
        >
          <div
            className={cn(
              'mx-auto flex h-16 max-w-sm items-center justify-between gap-1 rounded-full border px-2.5 shadow-[0_16px_40px_-14px_rgba(11,26,26,0.5)] backdrop-blur-xl',
              pathname.startsWith('/reels')
                ? 'border-background/10 bg-foreground/95 text-background'
                : 'border-border/80 bg-background/90 text-foreground',
            )}
          >
            <BottomLink href="/" label="Início" active={active('/')} dark={pathname.startsWith('/reels')}>
              <Home className="size-[22px]" strokeWidth={active('/') ? 2.4 : 1.8} />
            </BottomLink>
            <BottomLink href="/explorar" label="Explorar" active={active('/explorar')} dark={pathname.startsWith('/reels')}>
              <Compass className="size-[22px]" strokeWidth={active('/explorar') ? 2.4 : 1.8} />
            </BottomLink>
            <button
              type="button"
              onClick={() => openComposer('post')}
              aria-label={pathname.startsWith('/reels') ? 'Publicar reel' : 'Escolher da galeria para publicar'}
              className="flex size-12 shrink-0 items-center justify-center rounded-full brand-gradient text-primary-foreground shadow-lg shadow-primary/30 transition hover:brightness-105 active:scale-95"
            >
              <Plus className="size-6" strokeWidth={2.4} />
            </button>
            <BottomLink href="/reels" label="Reels" active={active('/reels')} dark={pathname.startsWith('/reels')}>
              <Clapperboard className="size-[22px]" strokeWidth={active('/reels') ? 2.4 : 1.8} />
            </BottomLink>
            <BottomLink href="/perfil" label="Perfil" active={active('/perfil')} dark={pathname.startsWith('/reels')}>
              <Avatar
                user={profile}
                size={26}
                className={cn('rounded-full', active('/perfil') && 'ring-2 ring-primary ring-offset-2 ring-offset-background')}
              />
            </BottomLink>
          </div>
        </nav>
      </div>
    </ComposerContext.Provider>
  )
}

function BootScreen() {
  const { status } = useConnection()
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center" role="status" aria-live="polite">
      <span className="relative flex size-16 items-center justify-center">
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-primary/15 border-t-primary" aria-hidden />
        <LogoMark className="size-11" />
      </span>
      <p className="text-xs font-medium leading-relaxed text-muted-foreground">
        {status === 'offline'
          ? 'Sem ligação à internet. A aguardar a rede…'
          : status === 'slow'
            ? 'Ligação lenta. A carregar com calma…'
            : 'A carregar a WorldChat…'}
      </p>
    </div>
  )
}

function MissingConfig() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <LogoMark className="size-16" />
      <h1 className="font-display text-2xl font-bold">Configuração do Supabase em falta</h1>
      <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
        Adicione as variáveis <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code> e <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> nas
        definições do projeto (Vars) para ligar a WorldChat à sua base de dados.
      </p>
    </main>
  )
}
