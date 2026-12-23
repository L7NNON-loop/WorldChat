'use client'

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ArrowLeft, RotateCcw, SendHorizontal } from 'lucide-react'
import { supabaseConfigured } from '@/lib/config'
import { getSupabase } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { AssistantMark } from './assistant-icon'
import { Spinner } from './modal'

type Message = { id: string; role: 'user' | 'assistant'; content: string }

const STORAGE_KEY = 'worldchat:assistant-chat'

const SUGGESTIONS = [
  'Como recupero a minha palavra-passe?',
  'Como ganho MT na WorldChat?',
  'Como instalo a app no iPhone?',
  'O que é o código de acesso rápido?',
]

const WELCOME: Message = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Olá! Sou o Assistente WorldChat. Posso ajudar com a conta, palavra-passe, carteira, publicações, reels, notificações e instalação da app. Em que posso ajudar?',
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
        clean.push({ id: m.id, role: m.role, content: m.content })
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

export function SupportAssistant({
  onClose,
  className,
}: {
  onClose?: () => void
  className?: string
}) {
  const uid = useId()
  const titleId = `${uid}-title`
  const inputId = `${uid}-input`
  const [messages, setMessages] = useState<Message[]>([WELCOME])
  const [hydrated, setHydrated] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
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
      const data = (await res.json().catch(() => ({}))) as { reply?: string; message?: string }
      if (!res.ok) throw new Error(data.message || 'Não foi possível obter resposta do assistente.')
      const reply = (data.reply || data.message || '').trim()
      if (!reply) throw new Error('Não consegui responder a essa mensagem. Tente reformular a pergunta.')
      setMessages((current) => [...current, { id: newId(), role: 'assistant', content: reply }])
    } catch (err) {
      const message = (err as Error)?.message || 'Não foi possível obter resposta do assistente.'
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
          <AssistantMark className="size-11 rounded-full" iconClassName="size-6" />
          <div className="min-w-0 flex-1">
            <h1 id={titleId} className="truncate font-display text-[15px] font-bold leading-tight">
              Assistente
            </h1>
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="size-1.5 rounded-full bg-online" aria-hidden /> WorldChat · Online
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
        aria-label="Conversa com o assistente"
      >
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
          {messages.map((message) => (
            <div
              key={message.id}
              className={cn('flex items-end gap-2', message.role === 'user' ? 'justify-end' : 'justify-start')}
            >
              {message.role === 'assistant' && <AssistantMark className="mb-0.5 size-8 rounded-full" iconClassName="size-4" />}
              <div
                className={cn(
                  'max-w-[82%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm',
                  message.role === 'user'
                    ? 'rounded-br-md bubble-mine'
                    : 'rounded-bl-md border bg-card text-card-foreground',
                )}
              >
                {message.content}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex items-end gap-2" aria-label="O assistente está a escrever">
              <AssistantMark className="mb-0.5 size-8 rounded-full" iconClassName="size-4" />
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
              Escreva a sua mensagem
            </label>
            <input
              ref={inputRef}
              id={inputId}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Escreva a sua dúvida..."
              maxLength={1500}
              autoComplete="off"
              enterKeyHint="send"
              className="h-12 flex-1 rounded-full border bg-muted/50 px-4 text-[15px] outline-none transition placeholder:text-muted-foreground focus:border-primary focus:bg-background"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Enviar mensagem"
              className="flex size-12 shrink-0 items-center justify-center rounded-full assistant-mark shadow-md shadow-primary/25 transition hover:brightness-105 active:scale-95 disabled:opacity-45"
            >
              {busy ? <Spinner className="size-4" /> : <SendHorizontal className="size-[19px]" aria-hidden />}
            </button>
          </form>
          <p className="text-center text-[10px] leading-relaxed text-muted-foreground">
            Respostas geradas por inteligência artificial. Nunca partilhe palavras-passe nem códigos de acesso.
          </p>
        </div>
      </div>
    </section>
  )
}
