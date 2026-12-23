'use client'

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Bot, RotateCcw, SendHorizontal, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Spinner } from './modal'

type Message = { id: string; role: 'user' | 'assistant'; content: string }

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

export function SupportAssistant() {
  const [messages, setMessages] = useState<Message[]>([WELCOME])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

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
      const res = await fetch('/api/support/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
  }

  const showSuggestions = messages.length === 1 && !busy

  return (
    <section aria-labelledby="assistant-title" className="flex flex-col overflow-hidden rounded-3xl border bg-card shadow-sm">
      <header className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3">
        <span className="relative flex size-10 shrink-0 items-center justify-center rounded-2xl brand-gradient text-primary-foreground">
          <Bot className="size-5" aria-hidden />
          <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-card bg-online" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="assistant-title" className="font-display text-sm font-bold leading-tight">
            Assistente WorldChat
          </h2>
          <p className="text-[11px] text-muted-foreground">Online · respostas inteligentes sobre o sistema</p>
        </div>
        <button
          type="button"
          onClick={reset}
          disabled={busy || messages.length === 1}
          className="flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-40"
          aria-label="Começar nova conversa"
        >
          <RotateCcw className="size-3.5" aria-hidden /> Nova
        </button>
      </header>

      <div
        className="no-scrollbar flex h-[min(56dvh,26rem)] min-h-64 flex-col gap-2.5 overflow-y-auto scroll-smooth px-3.5 py-4 sm:px-4"
        role="log"
        aria-live="polite"
        aria-label="Conversa com o assistente"
      >
        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              'max-w-[86%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed',
              message.role === 'user'
                ? 'ml-auto rounded-br-md bubble-mine'
                : 'mr-auto rounded-bl-md bg-muted text-foreground',
            )}
          >
            {message.content}
          </div>
        ))}
        {busy && (
          <div
            className="mr-auto flex items-center gap-1 rounded-2xl rounded-bl-md bg-muted px-3.5 py-3 text-foreground"
            aria-label="O assistente está a escrever"
          >
            {[0, 1, 2].map((dot) => (
              <span
                key={dot}
                className="size-1.5 animate-typing-dot rounded-full bg-muted-foreground"
                style={{ animationDelay: `${dot * 0.16}s` }}
              />
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex flex-col gap-2 border-t px-3.5 pb-3.5 pt-3 sm:px-4">
        {showSuggestions && (
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5" aria-label="Perguntas sugeridas">
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => void send(suggestion)}
                className="flex shrink-0 items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-[11px] font-semibold transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
              >
                <Sparkles className="size-3" aria-hidden /> {suggestion}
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
          <label htmlFor="support-assistant-input" className="sr-only">
            Escreva a sua mensagem
          </label>
          <input
            ref={inputRef}
            id="support-assistant-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Escreva a sua dúvida..."
            maxLength={1500}
            autoComplete="off"
            enterKeyHint="send"
            className="h-11 flex-1 rounded-full border bg-muted/50 px-4 text-[15px] outline-none transition placeholder:text-muted-foreground focus:border-primary focus:bg-background"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Enviar mensagem"
            className="flex size-11 shrink-0 items-center justify-center rounded-full brand-gradient text-primary-foreground shadow-md shadow-primary/20 transition hover:brightness-105 active:scale-95 disabled:opacity-45"
          >
            {busy ? <Spinner className="size-4" /> : <SendHorizontal className="size-[18px]" aria-hidden />}
          </button>
        </form>
        <p className="text-center text-[10px] leading-relaxed text-muted-foreground">
          Respostas geradas por inteligência artificial. Nunca partilhe palavras-passe nem códigos de acesso.
        </p>
      </div>
    </section>
  )
}
