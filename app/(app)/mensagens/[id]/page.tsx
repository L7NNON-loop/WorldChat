'use client'

import { use, useEffect, useRef, useState } from 'react'
import { limitToLast } from '@/lib/query'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowLeft, Ban, ChevronRight, Flag, Info, Mic, MoreVertical, Phone, User, UserMinus, UserPlus, Video } from 'lucide-react'
import { Avatar, UserName } from '@/components/eco/avatar'
import { ChatComposer } from '@/components/eco/chat/chat-composer'
import { MessageBubble } from '@/components/eco/chat/message-bubble'
import { GroupAvatar } from '@/components/eco/group-invite'
import { Modal, Processing } from '@/components/eco/modal'
import { ReportModal } from '@/components/eco/report-modal'
import { markChatDelivered, markChatRead, setMessageReaction, toggleBlock, votePoll } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useAllUsers, useList, useRtdb } from '@/lib/hooks'
import { inactivityLabel, isUserOnline, usePresenceNow } from '@/lib/presence'
import type { Chat, Message } from '@/lib/types'
import { cn } from '@/lib/utils'

const dayKey = (ts: number) => new Date(ts).toDateString()

function dayLabel(ts: number) {
  const d = new Date(ts)
  const now = new Date()
  const yesterday = new Date()
  yesterday.setDate(now.getDate() - 1)
  if (dayKey(ts) === dayKey(now.getTime())) return 'Hoje'
  if (dayKey(ts) === dayKey(yesterday.getTime())) return 'Ontem'
  return d.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })
}

function seenLabel(ts: number) {
  const d = new Date(ts)
  const now = new Date()
  const yesterday = new Date()
  yesterday.setDate(now.getDate() - 1)
  const time = d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
  if (dayKey(ts) === dayKey(now.getTime())) return `Visto ${time}`
  if (dayKey(ts) === dayKey(yesterday.getTime())) return `Visto ontem às ${time}`
  return `Visto a ${d.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short' })} às ${time}`
}

export default function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { user } = useAuth()
  const { users } = useAllUsers()
  const { data: chat, loading } = useRtdb<Chat>(`chats/${id}`)
  const { list } = useList<Message>(`messages/${id}`, [limitToLast(300)])
  const { data: typing } = useRtdb<Record<string, number>>(`typing/${id}`)
  const { data: recording } = useRtdb<Record<string, number>>(`recording/${id}`)
  const { data: reads } = useRtdb<Record<string, number>>(`chatReads/${id}`)
  const { data: delivered } = useRtdb<Record<string, number>>(`chatDelivered/${id}`)
  const { data: pollVotes } = useRtdb<Record<string, Record<string, string>>>(`pollVotes/${id}`)
  const pnow = usePresenceNow()
  const otherUid = chat?.type === 'dm' ? (Object.keys(chat.members).find((m) => m !== user?.uid) ?? null) : null
  const { data: iBlocked } = useRtdb<number>(user && otherUid ? `blocks/${user.uid}/${otherUid}` : null)
  const { data: blockedMe } = useRtdb<number>(user && otherUid ? `blocks/${otherUid}/${user.uid}` : null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const messages = [...list].sort((a, b) => a.createdAt - b.createdAt)

  useEffect(() => {
    const scrollToEnd = () => {
      const el = listRef.current
      if (el) el.scrollTop = el.scrollHeight
    }
    scrollToEnd()
    // Invite previews and images load after the first paint and grow the list.
    const timers = [setTimeout(scrollToEnd, 180), setTimeout(scrollToEnd, 650)]
    if (user && chat?.members?.[user.uid]) {
      markChatDelivered(id, user.uid)
      if (document.visibilityState === 'visible') markChatRead(id, user.uid)
    }
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, id, user, chat?.updatedAt])

  useEffect(() => {
    if (!user) return
    const markVisible = () => {
      if (document.visibilityState !== 'visible') return
      markChatDelivered(id, user.uid)
      markChatRead(id, user.uid)
    }
    window.addEventListener('focus', markVisible)
    document.addEventListener('visibilitychange', markVisible)
    return () => {
      window.removeEventListener('focus', markVisible)
      document.removeEventListener('visibilitychange', markVisible)
    }
  }, [id, user])

  useEffect(() => {
    setReplyTo(null)
  }, [id])

  if (loading) return <Processing label="A abrir conversa..." />
  if (!chat || !user || !chat.members?.[user.uid])
    return <p className="p-10 text-center text-sm text-muted-foreground">Conversa não encontrada.</p>

  const members = Object.keys(chat.members)
  const others = members.filter((m) => m !== user.uid)
  const other = chat.type === 'dm' ? users[otherUid ?? ''] : null
  const now = Date.now()
  const typers = Object.entries(typing ?? {}).filter(([u, t]) => u !== user.uid && Number(t) > now - 7000)
  const recorders = Object.entries(recording ?? {}).filter(([u, t]) => u !== user.uid && Number(t) > now - 20000)
  const blocked = Boolean(iBlocked)
  const blockedByOther = Boolean(blockedMe)
  const canInteract = !blocked && !blockedByOther
  const infoHref = `/mensagens/${id}/info`

  const lastMine = [...messages].reverse().find((m) => m.kind !== 'system' && m.uid === user.uid) ?? null
  const readMoments = others.map((o) => reads?.[o] ?? 0)
  const allRead = lastMine !== null && readMoments.length > 0 && readMoments.every((t) => t >= lastMine.createdAt)
  const seenAt = allRead ? Math.min(...readMoments) : 0
  const deliveredToAll =
    lastMine !== null && others.length > 0 && others.every((o) => (delivered?.[o] ?? 0) >= lastMine.createdAt)
  const lastTheirs = [...messages].reverse().find((m) => m.kind !== 'system' && m.uid !== user.uid) ?? null

  // Bubble grouping skips system notices so avatars and tails stay attached to real messages.
  const prevBubble = new Map<string, Message | null>()
  const nextBubble = new Map<string, Message | null>()
  let prevRef: Message | null = null
  for (const m of messages) {
    if (m.kind === 'system') continue
    prevBubble.set(m.id, prevRef)
    prevRef = m
  }
  let nextRef: Message | null = null
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i]
    if (m.kind === 'system') continue
    nextBubble.set(m.id, nextRef)
    nextRef = m
  }

  const statusLine = recorders.length
    ? chat.type === 'group'
      ? `${recorders.length} a gravar áudio…`
      : 'a gravar áudio…'
    : typers.length
      ? chat.type === 'group'
        ? `${typers.length} a escrever…`
        : 'a escrever…'
      : chat.type === 'group'
        ? `${members.length} membros · toque para ver detalhes`
        : isUserOnline(other, pnow)
          ? 'Online agora'
          : inactivityLabel(other, pnow)

  async function onToggleBlock() {
    if (!otherUid) return
    try {
      await toggleBlock(user!.uid, otherUid, !blocked)
      setMenuOpen(false)
      toast.success(blocked ? 'Contacto desbloqueado.' : 'Contacto bloqueado.')
    } catch {
      toast.error('Não foi possível atualizar o bloqueio.')
    }
  }

  async function react(message: Message, key: string | null) {
    if (!user) return
    const next = message.reactions?.[user.uid] === key ? null : key
    try {
      await setMessageReaction(id, message.id, user.uid, next)
    } catch {
      toast.error('Não foi possível reagir à mensagem.')
    }
  }

  function startReply(message: Message) {
    setReplyTo(message)
    const input = document.getElementById(`msg-${id}`) as HTMLInputElement | null
    input?.focus()
  }

  const headerInner = (
    <>
      {chat.type === 'group' ? (
        <GroupAvatar chat={chat} size={40} />
      ) : (
        <Avatar user={other} size={40} online={isUserOnline(other, pnow)} />
      )}
      <span className="min-w-0 flex-1 text-left">
        {chat.type === 'group' ? (
          <span className="flex min-w-0 items-center gap-0.5">
            <span className="truncate text-[14px] font-semibold">{chat.name}</span>
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          </span>
        ) : (
          <span className="flex min-w-0 items-center gap-0.5">
            <UserName user={other} className="text-[14px]" />
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          </span>
        )}
        <span
          className={cn(
            'block truncate text-[11px]',
            typers.length || recorders.length ? 'font-semibold text-primary' : 'text-muted-foreground',
          )}
          aria-live="polite"
        >
          {statusLine}
        </span>
      </span>
    </>
  )

  return (
    <div className="mx-auto flex h-dvh max-w-2xl flex-col md:border-x">
      <h1 className="sr-only">
        {chat.type === 'group' ? `Conversa do grupo ${chat.name}` : other?.username ? `Conversa com @${other.username}` : 'Conversa'}
      </h1>
      <header className="flex items-center gap-2 border-b bg-background/95 px-2.5 py-2 backdrop-blur">
        <Link href="/mensagens" className="rounded-full p-1.5 hover:bg-muted" aria-label="Voltar às mensagens">
          <ArrowLeft className="size-5" />
        </Link>
        {chat.type === 'group' ? (
          <Link href={infoHref} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1 py-0.5 transition hover:bg-muted/60" aria-label="Informações do grupo">
            {headerInner}
          </Link>
        ) : (
          <Link href={`/u/${other?.username ?? ''}`} className="flex min-w-0 flex-1 items-center gap-2.5" aria-label={`Perfil de ${other?.username ?? 'contacto'}`}>
            {headerInner}
          </Link>
        )}
        {blocked && (
          <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-[11px] font-bold text-destructive">Bloqueado</span>
        )}
        {chat.type === 'group' ? (
          <Link
            href={infoHref}
            className="rounded-full p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Informações e definições do grupo"
          >
            <Info className="size-[20px]" />
          </Link>
        ) : (
          otherUid && (
            <>
              <button
                type="button"
                onClick={() => toast('Chamadas de voz disponíveis em breve.')}
                className="rounded-full p-1.5 text-foreground/80 transition hover:bg-muted hover:text-foreground"
                aria-label="Chamada de voz"
              >
                <Phone className="size-[19px]" />
              </button>
              <button
                type="button"
                onClick={() => toast('Chamadas de vídeo disponíveis em breve.')}
                className="rounded-full p-1.5 text-foreground/80 transition hover:bg-muted hover:text-foreground"
                aria-label="Chamada de vídeo"
              >
                <Video className="size-[21px]" />
              </button>
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="rounded-full p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                aria-label="Opções da conversa"
              >
                <MoreVertical className="size-[18px]" />
              </button>
            </>
          )
        )}
      </header>

      <div ref={listRef} className="flex flex-1 flex-col overflow-y-auto px-3 py-4 sm:px-4">
        {messages.length === 0 && (
          <p className="m-auto max-w-xs text-center text-sm text-muted-foreground">
            {chat.type === 'dm' ? 'Diga olá e comece a conversa.' : 'Sem mensagens neste grupo. Envie a primeira.'}
          </p>
        )}
        {messages.map((m, i) => {
          const prevAny = messages[i - 1]
          const newDay = !prevAny || dayKey(prevAny.createdAt) !== dayKey(m.createdAt)
          const daySeparator = newDay && (
            <div className="my-4 flex items-center justify-center">
              <span className="rounded-full bg-muted px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                {dayLabel(m.createdAt)}
              </span>
            </div>
          )

          if (m.kind === 'system') {
            const EventIcon = m.systemEvent === 'leave' ? UserMinus : UserPlus
            return (
              <div key={m.id}>
                {daySeparator}
                <div className="my-2.5 flex justify-center px-4">
                  <p className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-center text-[11.5px] font-medium leading-snug text-muted-foreground">
                    <EventIcon className="size-3.5 shrink-0 text-primary" aria-hidden />
                    <span className="break-words">{m.text}</span>
                  </p>
                </div>
              </div>
            )
          }

          const prev = prevBubble.get(m.id) ?? null
          const next = nextBubble.get(m.id) ?? null
          const showAuthor = !prev || prev.uid !== m.uid || dayKey(prev.createdAt) !== dayKey(m.createdAt)
          const tail = !next || next.uid !== m.uid || dayKey(next.createdAt) !== dayKey(m.createdAt)
          return (
            <div key={m.id}>
              {daySeparator}
              <MessageBubble
                message={m}
                mine={m.uid === user.uid}
                author={users[m.uid]}
                replyAuthor={m.replyTo ? users[m.replyTo.uid] : undefined}
                showAuthor={showAuthor}
                tail={tail}
                pollVotes={pollVotes?.[m.id] ?? null}
                myUid={user.uid}
                canVote={canInteract}
                onVote={(optionId) =>
                  votePoll(id, m.id, user.uid, optionId).catch(() => toast.error('Não foi possível registar o voto.'))
                }
                onReply={startReply}
                onReact={(key) => react(m, key)}
              />
              {lastMine?.id === m.id && canInteract && others.length > 0 && (
                <p className={cn('mt-2 text-right text-[11px]', seenAt ? 'text-primary' : 'text-muted-foreground')} aria-live="polite">
                  {seenAt ? seenLabel(seenAt) : deliveredToAll ? 'Entregue' : 'Enviada'}
                </p>
              )}
              {lastTheirs?.id === m.id && canInteract && !recorders.length && !typers.length && (
                <p className="mt-1.5 pl-9 text-[11px] text-muted-foreground">Toque e segure para reagir</p>
              )}
            </div>
          )
        })}
        {recorders.length > 0 && (
          <div className="mt-2 flex w-fit items-center gap-2 rounded-3xl bg-muted px-4 py-2.5 text-sm text-muted-foreground" role="status">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-destructive opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-destructive" />
            </span>
            <Mic className="size-4 text-destructive" /> A gravar áudio…
          </div>
        )}
        {!recorders.length && typers.length > 0 && (
          <div className="mt-2 flex w-fit gap-1 rounded-3xl bg-muted px-4 py-3" aria-label="A escrever">
            {[0, 1, 2].map((d) => (
              <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${d * 150}ms` }} />
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {blocked ? (
        <div className="flex flex-col items-center gap-3 border-t p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-center">
          <p className="text-sm text-muted-foreground">Bloqueou este contacto. Desbloqueie para voltar a enviar mensagens.</p>
          <button
            onClick={onToggleBlock}
            className="h-10 rounded-full bg-foreground px-6 text-sm font-semibold text-background transition hover:bg-foreground/90"
          >
            Desbloquear
          </button>
        </div>
      ) : blockedByOther ? (
        <div className="border-t p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-center text-sm text-muted-foreground">
          Não é possível enviar mensagens para este contacto neste momento.
        </div>
      ) : (
        <ChatComposer
          chatId={id}
          uid={user.uid}
          members={members}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          replyAuthorName={replyTo ? (replyTo.uid === user.uid ? undefined : users[replyTo.uid]?.username) : undefined}
        />
      )}

      <Modal open={menuOpen} onClose={() => setMenuOpen(false)} title="Opções da conversa">
        <div className="flex flex-col p-2">
          {other?.username && (
            <Link
              href={`/u/${other.username}`}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition hover:bg-muted"
            >
              <User className="size-5" /> Ver perfil
            </Link>
          )}
          <button
            onClick={() => {
              setMenuOpen(false)
              setReportOpen(true)
            }}
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition hover:bg-muted"
          >
            <Flag className="size-5" /> Denunciar contacto
          </button>
          <button
            onClick={onToggleBlock}
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium text-destructive transition hover:bg-destructive/10"
          >
            <Ban className="size-5" /> {blocked ? 'Desbloquear contacto' : 'Bloquear contacto'}
          </button>
        </div>
      </Modal>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Denunciar contacto"
        targetType="user"
        targetId={otherUid ?? id}
        targetUid={otherUid ?? undefined}
      />
    </div>
  )
}
