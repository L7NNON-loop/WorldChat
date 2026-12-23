'use client'

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, RotateCcw, SendHorizontal, Share2, Wallet } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { supabaseConfigured } from '@/lib/config'
import { formatMT } from '@/lib/constants'
import { fullStats, type SharedStats } from '@/lib/stats-share'
import { getSupabase } from '@/lib/supabase/client'
import type { PostStats } from '@/lib/types'
import { WORLDAI_NAME, getWorldAiScreen, type WorldAiScreenId } from '@/lib/worldai'
import { cn } from '@/lib/utils'
import { AssistantMark } from './assistant-icon'
import { VerifiedBadge } from './avatar'
import { Spinner } from './modal'
import { StatsShareCard, StatsShareModal } from './stats-share'
import { WorldAiScreenPreview } from './worldai-screen-preview'

type Message = {
  id: string
  role: 'user' | 'assistant'
  content: string
  screenId?: WorldAiScreenId
  stats?: SharedStats
  walletMt?: number | null
}

const STORAGE_KEY = 'worldchat:assistant-chat'

const SUGGESTIONS = [
  'Ver as minhas estatísticas',
  'Abre a carteira',
  'Acede ao painel de controlo',
  'Quanto é 18% de 750?',
  'Como recupero a palavra-passe?',
]

const WELCOME: Message = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Olá! Sou a WorldAI, a assistente verificada da WorldChat. Podes perguntar-me qualquer coisa — conta, carteira, reels, cálculos, ideias ou só conversar. Em que posso ajudar?',
}

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

function readStored(): Message[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return [WELCOME]
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return [WELCOME]
    const clean: Message[] = []
    for (const item of parsed) {
      const m = item as Partial<Message> | null
      if (!m) continue
      if ((m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && typeof m.id === 'string') {
        const screen = typeof m.screenId === 'string' ? getWorldAiScreen(m.screenId) : undefined
        const rawStats = m.stats as Partial<PostStats> | undefined
        const hasStats =
          rawStats &&
          typeof rawStats === 'object' &&
          (['views', 'likes', 'comments', 'followers', 'posts'] as const).some((key) => typeof rawStats[key] === 'number')
        clean.push({
          id: m.id,
          role: m.role,
          content: m.content,
          ...(screen ? { screenId: screen.id } : {}),
          ...(hasStats ? { stats: fullStats(rawStats) } : {}),
          ...(hasStats && typeof m.walletMt === 'number' ? { walletMt: m.walletMt } : {}),
        })
      }
    }
    if (!clean.length) return [WELCOME]
    // A browser refresh mid-answer leaves a trailing user message; keep what we have and
    // let the person ask again without showing a stuck typing indicator.
    return clean.slice(-40)
  } catch {
    return [WELCOME]
  }
}

function store(messages: Message[]) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)))
  } catch {
    /* private mode can block storage */
  }
}

async function accessToken(): Promise<string | null> {
  if (!supabaseConfigured) return null
  try {
    const { data } = await getSupabase().auth.getSession()
    return data.session?.access_token ?? null
  } catch {
    return null
  }
}

type ChatReply = {
  reply?: string
  message?: string
  screen?: { id?: string }
  stats?: Partial<PostStats>
  walletMt?: number | null
}

export function SupportAssistant({
  onClose,
  className,
}: {
  onClose?: () => void
  className?: string
}) {
  const router = useRouter()
  const { profile } = useAuth()
  const uid = useId()
  const titleId = `${uid}-title`
  const inputId = `${uid}-input`
  const [messages, setMessages] = useState<Message[]>([WELCOME])
  const [hydrated, setHydrated] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [shareStats, setShareStats] = useState<SharedStats | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setMessages(readStored())
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (hydrated) store(messages)
  }, [messages, hydrated])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [messages, busy])

  async function send(text: string) {
    const content = text.trim().slice(0, 1500)
    if (!content || busy) return
    const userMessage: Message = { id: newId(), role: 'user', content }
    const history = [...messages, userMessage]
    setMessages(history)
    setInput('')
    setError('')
    setBusy(true)
    try {
      const token = await accessToken()
      const res = await fetch('/api/support/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          messages: history.slice(-18).map(({ role, content: message }) => ({ role, content: message })),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as ChatReply
      if (!res.ok) throw new Error(data.message || 'Não foi possível obter resposta da WorldAI.')
      const reply = (data.reply || '').trim()
      if (!reply) throw new Error('Não consegui responder a essa mensagem. Tente reformular a pergunta.')
      const screen = typeof data.screen?.id === 'string' ? getWorldAiScreen(data.screen.id) : undefined
      const stats = data.stats ? fullStats(data.stats) : undefined
      setMessages((current) => [
        ...current,
        {
          id: newId(),
          role: 'assistant',
          content: reply,
          ...(screen ? { screenId: screen.id } : {}),
          ...(stats ? { stats, walletMt: typeof data.walletMt === 'number' ? data.walletMt : null } : {}),
        },
      ])
    } catch (err) {
      const message = (err as Error)?.message || 'Não foi possível obter resposta da WorldAI.'
      setError(message)
      setMessages((current) => [
        ...current,
        {
          id: newId(),
          role: 'assistant',
          content: 'Não consegui responder agora. Tente novamente ou abra um pedido em "Pedidos e contactos".',
        },
      ])
    } finally {
      setBusy(false)
      inputRef.current?.focus()
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void send(input)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    // Enter confirms an IME composition in CJK keyboards; never submit while composing.
    if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
  }

  function reset() {
    setMessages([WELCOME])
    setError('')
    setInput('')
    try {
      sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      /* ignore */
    }
    inputRef.current?.focus()
  }

  const showSuggestions = messages.length === 1 && !busy

  return (
    <>
      <section aria-labelledby={titleId} className={cn('flex min-h-0 flex-1 flex-col bg-background', className)}>
        <header className="shrink-0 border-b bg-background/90 backdrop-blur">
          <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 py-3">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground transition hover:bg-muted active:scale-95"
                aria-label="Voltar"
              >
                <ArrowLeft className="size-5" aria-hidden />
              </button>
            )}
            <span className="relative shrink-0">
              <AssistantMark className="size-11 rounded-full" iconClassName="size-6" />
              <span className="absolute -bottom-0.5 -right-0.5 flex size-[18px] items-center justify-center rounded-full bg-background">
                <VerifiedBadge className="size-[17px]" />
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <h1 id={titleId} className="flex items-center gap-1.5 truncate font-display text-[15px] font-bold leading-tight">
                {WORLDAI_NAME}
                <VerifiedBadge className="size-4" />
              </h1>
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="size-1.5 rounded-full bg-online" aria-hidden /> Verificada · Online
              </p>
            </div>
            <button
              type="button"
              onClick={reset}
              disabled={busy || messages.length === 1}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-40"
              aria-label="Começar nova conversa"
            >
              <RotateCcw className="size-3.5" aria-hidden /> Nova
            </button>
          </div>
        </header>

        <div
          className="no-scrollbar min-h-0 flex-1 overflow-y-auto scroll-smooth"
          role="log"
          aria-live="polite"
          aria-label="Conversa com a WorldAI"
        >
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
            {messages.map((message) => {
              const screen = message.screenId ? getWorldAiScreen(message.screenId) : undefined
              return (
                <div
                  key={message.id}
                  className={cn('flex items-end gap-2', message.role === 'user' ? 'justify-end' : 'justify-start')}
                >
                  {message.role === 'assistant' && (
                    <span className="relative mb-0.5 shrink-0">
                      <AssistantMark className="size-8 rounded-full" iconClassName="size-4" />
                      <span className="absolute -bottom-0.5 -right-0.5 flex size-3.5 items-center justify-center rounded-full bg-background">
                        <VerifiedBadge className="size-3.5" />
                      </span>
                    </span>
                  )}
                  <div
                    className={cn(
                      'flex min-w-0 flex-col gap-2',
                      message.role === 'assistant' ? 'max-w-[86%] items-start' : 'max-w-[82%] items-end',
                    )}
                  >
                    <div
                      className={cn(
                        'whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm',
                        message.role === 'user'
                          ? 'rounded-br-md bubble-mine'
                          : 'rounded-bl-md border bg-card text-card-foreground',
                      )}
                    >
                      {message.content}
                    </div>

                    {message.role === 'assistant' && screen && (
                      <WorldAiScreenPreview screen={screen} onOpen={() => router.push(screen.href)} />
                    )}

                    {message.role === 'assistant' && message.stats && (
                      <div className="animate-rise flex w-[270px] max-w-full flex-col gap-2">
                        <StatsShareCard stats={message.stats} username={profile?.username} className="w-full" />
                        <div className="flex items-center gap-1.5">
                          {typeof message.walletMt === 'number' && (
                            <span className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-full border bg-card px-3 text-[11px] font-semibold">
                              <Wallet className="size-3.5 shrink-0 text-primary" aria-hidden />
                              <span className="truncate">Saldo {formatMT(message.walletMt)}</span>
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setShareStats(message.stats ?? null)}
                            className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 text-[11px] font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95"
                          >
                            <Share2 className="size-3.5" aria-hidden /> Partilhar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
            {busy && (
              <div className="flex items-end gap-2" aria-label="A WorldAI está a escrever">
                <span className="relative mb-0.5 shrink-0">
                  <AssistantMark className="size-8 rounded-full" iconClassName="size-4" />
                  <span className="absolute -bottom-0.5 -right-0.5 flex size-3.5 items-center justify-center rounded-full bg-background">
                    <VerifiedBadge className="size-3.5" />
                  </span>
                </span>
                <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border bg-card px-4 py-3.5">
                  {[0, 1, 2].map((dot) => (
                    <span
                      key={dot}
                      className="size-1.5 animate-typing-dot rounded-full bg-muted-foreground"
                      style={{ animationDelay: `${dot * 0.16}s` }}
                    />
                  ))}
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        </div>

        <div className="shrink-0 border-t bg-background px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-4">
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-2.5">
            {showSuggestions && (
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5" aria-label="Perguntas sugeridas">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void send(suggestion)}
                    className="shrink-0 rounded-full border bg-card px-3.5 py-2 text-xs font-semibold transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
            {error && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            )}
            <form onSubmit={submit} className="flex items-center gap-2">
              <label htmlFor={inputId} className="sr-only">
                Escreva a sua mensagem para a WorldAI
              </label>
              <input
                ref={inputRef}
                id={inputId}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Pergunte à WorldAI..."
                maxLength={1500}
                autoComplete="off"
                enterKeyHint="send"
                className="h-12 flex-1 rounded-full border bg-muted/50 px-4 text-[15px] outline-none transition placeholder:text-muted-foreground focus:border-primary focus:bg-background"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Enviar mensagem à WorldAI"
                className="flex size-12 shrink-0 items-center justify-center rounded-full assistant-mark shadow-md shadow-primary/25 transition hover:brightness-105 active:scale-95 disabled:opacity-45"
              >
                {busy ? <Spinner className="size-4" /> : <SendHorizontal className="size-[19px]" aria-hidden />}
              </button>
            </form>
            <p className="text-center text-[10px] leading-relaxed text-muted-foreground">
              WorldAI é uma IA verificada e pode responder a qualquer pergunta. Nunca partilhe palavras-passe nem códigos de acesso.
            </p>
          </div>
        </div>
      </section>

      <StatsShareModal
        open={Boolean(shareStats)}
        onClose={() => setShareStats(null)}
        stats={shareStats ?? {}}
        username={profile?.username}
      />
    </>
  )
}
