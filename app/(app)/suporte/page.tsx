'use client'

import { useState, type FormEvent } from 'react'
import { limitToLast } from '@/lib/query'
import { toast } from 'sonner'
import { LifeBuoy, Mail, MessageSquareText, Phone } from 'lucide-react'
import { Spinner } from '@/components/eco/modal'
import { SupportAssistant } from '@/components/eco/support-assistant'
import { createTicket, replyTicket } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '@/lib/config'
import { timeAgo } from '@/lib/constants'
import { useList } from '@/lib/hooks'
import type { Ticket } from '@/lib/types'
import { cn } from '@/lib/utils'

const STATUS = { open: ['Aberto', 'bg-warning/15 text-warning'], answered: ['Respondido', 'bg-primary/10 text-primary'], closed: ['Fechado', 'bg-muted text-muted-foreground'] } as const

type Tab = 'assistant' | 'tickets'

export default function SupportPage() {
  const { user } = useAuth()
  const { list } = useList<Ticket>('tickets', [limitToLast(80)])
  const mine = list.filter((t) => t.uid === user?.uid).sort((a, b) => b.createdAt - a.createdAt)
  const [tab, setTab] = useState<Tab>('assistant')
  const [form, setForm] = useState({ subject: '', category: 'Carteira e saques', message: '' })
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user || !form.subject.trim() || !form.message.trim()) return toast.error('Preencha o assunto e a mensagem.')
    setBusy(true)
    try {
      await createTicket(user.uid, form)
      setForm({ subject: '', category: form.category, message: '' })
      toast.success('Pedido de suporte enviado.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold">Suporte</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Fale com a WorldAI, a assistente verificada, para respostas imediatas sobre a conta, a carteira, publicações, cálculos
          ou qualquer outra pergunta — ou abra um pedido para a equipa.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-1.5 rounded-full border bg-muted/50 p-1.5" role="tablist" aria-label="Suporte">
        <button
          type="button"
          role="tab"
          id="support-tab-assistant"
          aria-selected={tab === 'assistant'}
          aria-controls="support-panel-assistant"
          onClick={() => setTab('assistant')}
          className={cn(
            'flex h-10 items-center justify-center gap-2 rounded-full text-sm font-semibold transition',
            tab === 'assistant' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <MessageSquareText className="size-4" aria-hidden /> WorldAI
        </button>
        <button
          type="button"
          role="tab"
          id="support-tab-tickets"
          aria-selected={tab === 'tickets'}
          aria-controls="support-panel-tickets"
          onClick={() => setTab('tickets')}
          className={cn(
            'flex h-10 items-center justify-center gap-2 rounded-full text-sm font-semibold transition',
            tab === 'tickets' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <LifeBuoy className="size-4" aria-hidden /> Pedidos e contactos
        </button>
      </div>

      {tab === 'assistant' && (
        <div id="support-panel-assistant" role="tabpanel" aria-labelledby="support-tab-assistant">
          <SupportAssistant />
        </div>
      )}

      {tab === 'tickets' && (
        <div id="support-panel-tickets" role="tabpanel" aria-labelledby="support-tab-tickets" className="flex flex-col gap-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <a href={`mailto:${SUPPORT_EMAIL}`} className="flex items-center gap-3 rounded-2xl border p-4 hover:bg-muted">
              <Mail className="size-5 text-primary" aria-hidden />
              <span className="min-w-0 break-all text-sm font-medium">{SUPPORT_EMAIL}</span>
            </a>
            <a href={`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`} className="flex items-center gap-3 rounded-2xl border p-4 hover:bg-muted">
              <Phone className="size-5 text-primary" aria-hidden />
              <span className="text-sm font-medium">{SUPPORT_PHONE}</span>
            </a>
          </div>

          <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border p-5">
            <h2 className="font-display text-lg font-semibold">Abrir pedido</h2>
            <select aria-label="Categoria" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="h-11 rounded-xl border bg-muted/50 px-3 text-sm">
              {['Carteira e saques', 'Conta', 'Publicações', 'Denúncia', 'Outro'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <input aria-label="Assunto" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Assunto" maxLength={100} className="h-11 rounded-xl border bg-muted/50 px-3 text-sm outline-none focus:border-primary" />
            <textarea aria-label="Mensagem" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Descreva o problema..." rows={4} maxLength={2000} className="resize-none rounded-xl border bg-muted/50 p-3 text-sm leading-relaxed outline-none focus:border-primary" />
            <button disabled={busy} className="flex h-11 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground">{busy ? <Spinner className="size-4" /> : 'Enviar'}</button>
          </form>

          <section className="flex flex-col gap-3">
            <h2 className="font-display text-lg font-semibold">Os meus pedidos</h2>
            {mine.length === 0 && <p className="text-sm text-muted-foreground">Sem pedidos ainda.</p>}
            {mine.map((t) => <TicketCard key={t.id} ticket={t} from="user" />)}
          </section>
        </div>
      )}
    </div>
  )
}

export function TicketCard({ ticket, from, extra }: { ticket: Ticket; from: 'user' | 'admin'; extra?: React.ReactNode }) {
  const [reply, setReply] = useState('')
  const replies = Object.values(ticket.replies ?? {}).sort((a, b) => a.createdAt - b.createdAt)
  const [label, cls] = STATUS[ticket.status]
  return (
    <article className="flex flex-col gap-3 rounded-2xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{ticket.subject}</h3>
          <p className="text-xs text-muted-foreground">{ticket.category} · {timeAgo(ticket.createdAt)}</p>
        </div>
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold', cls)}>{label}</span>
      </div>
      <p className="text-sm leading-relaxed">{ticket.message}</p>
      {replies.map((r, i) => (
        <p key={i} className={cn('rounded-2xl px-3 py-2 text-sm leading-relaxed', r.from === 'admin' ? 'bg-primary/10' : 'bg-muted')}>
          <strong className="block text-xs">{r.from === 'admin' ? 'Equipa WorldChat' : 'Você'}</strong>
          {r.text}
        </p>
      ))}
      {ticket.status !== 'closed' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (!reply.trim()) return
            await replyTicket(ticket.id, from, reply)
            setReply('')
          }}
          className="flex gap-2"
        >
          <input aria-label="Responder" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Responder..." className="h-10 flex-1 rounded-xl border bg-muted/50 px-3 text-sm outline-none focus:border-primary" />
          <button className="rounded-xl bg-foreground px-4 text-sm font-semibold text-background">Enviar</button>
        </form>
      )}
      {extra}
    </article>
  )
}
