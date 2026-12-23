'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { MessageCircle, Plus, Search, SquarePen, UserPlus, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { AssistantMark } from '@/components/eco/assistant-icon'
import { Avatar, UserName, VerifiedBadge } from '@/components/eco/avatar'
import { useComposer } from '@/components/eco/app-shell'
import { NewGroupModal } from '@/components/eco/chat/new-group-modal'
import { GroupSearchModal } from '@/components/eco/chat/group-search-modal'
import { FollowPill } from '@/components/eco/follow-button'
import { GroupAvatar } from '@/components/eco/group-invite'
import { EmptyState, Modal, Processing } from '@/components/eco/modal'
import { markChatDelivered, openDM } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useBlockedUsers } from '@/lib/blocks'
import { timeAgo } from '@/lib/constants'
import { useAllUsers, useRtdb, useUser, useUserChats } from '@/lib/hooks'
import { inactivityLabel, isUserOnline, usePresenceNow } from '@/lib/presence'
import type { Chat, FriendRequest, UserProfile } from '@/lib/types'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'unread' | 'active' | 'groups'

/** Horizontal row of notes/online people avatars, Instagram-style. */
function NotesRow({ people }: { people: UserProfile[] }) {
  const { user, profile } = useAuth()
  const router = useRouter()
  const openComposer = useComposer()
  const [busy, setBusy] = useState<string | null>(null)

  async function message(uid: string) {
    if (!user || busy) return
    setBusy(uid)
    try {
      const id = await openDM(user.uid, uid)
      router.push(`/mensagens/${id}`)
    } catch (err) {
      toast.error((err as Error)?.message || 'Não foi possível abrir a conversa.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-label="Notas e pessoas online" className="px-1 pb-1">
      <ul className="no-scrollbar flex gap-3.5 overflow-x-auto px-3 pb-1 pt-9 sm:gap-5">
        <li className="flex w-[70px] shrink-0 flex-col items-center gap-1.5">
          <div className="relative">
            {profile?.avatar && (
              <span className="absolute -top-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-2xl border bg-card px-2.5 py-1 text-[10px] font-medium text-muted-foreground shadow-sm">
                A sua nota…
              </span>
            )}
            <button
              type="button"
              onClick={() => openComposer('story')}
              className="block rounded-full transition active:scale-95"
              aria-label="Criar nota ou história"
            >
              <Avatar user={profile} size={62} ring />
            </button>
            <button
              type="button"
              onClick={() => openComposer('story')}
              className="absolute bottom-0 right-0 flex size-5 items-center justify-center rounded-full border-2 border-background bg-foreground text-background transition hover:scale-105"
              aria-label="Adicionar à sua nota"
            >
              <Plus className="size-3" strokeWidth={3} />
            </button>
          </div>
          <span className="w-full truncate text-center text-[11px] font-medium text-muted-foreground">A sua nota</span>
        </li>
        {people.map((u) => (
          <li key={u.uid} className="flex w-[70px] shrink-0 flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => message(u.uid)}
              disabled={busy === u.uid}
              className="rounded-full transition active:scale-95 disabled:opacity-60"
              aria-label={`Enviar mensagem a ${u.username}, online agora`}
            >
              <Avatar user={u} size={62} ring online />
            </button>
            <span className="w-full truncate text-center text-[11px] font-medium">{u.username}</span>
          </li>
        ))}
        {people.length === 0 && (
          <li className="flex min-w-0 flex-1 items-center">
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">
              Quando alguém estiver online, aparece aqui com a bolinha verde — toque para abrir a conversa.
            </p>
          </li>
        )}
      </ul>
    </section>
  )
}

/** Dismissible follow/friend suggestions shown below the conversations. */
function Suggestions() {
  const { user } = useAuth()
  const { users } = useAllUsers()
  const { hidden } = useBlockedUsers(user?.uid)
  const { data: following } = useRtdb<Record<string, number>>(user ? `following/${user.uid}` : null)
  const { data: friends } = useRtdb<Record<string, number>>(user ? `friends/${user.uid}` : null)
  const { data: incoming } = useRtdb<Record<string, FriendRequest>>(user ? `friendRequests/${user.uid}` : null)
  const [dismissed, setDismissed] = useState<string[]>([])
  const now = usePresenceNow()

  const suggestions = useMemo(() => {
    const me = user?.uid
    if (!me) return []
    return Object.values(users)
      .filter(
        (u) =>
          u.uid !== me &&
          Boolean(u.username) &&
          !hidden.has(u.uid) &&
          !dismissed.includes(u.uid) &&
          !following?.[u.uid] &&
          !friends?.[u.uid] &&
          !incoming?.[u.uid],
      )
      .sort((a, b) => Number(isUserOnline(b, now)) - Number(isUserOnline(a, now)))
      .slice(0, 5)
  }, [users, user?.uid, following, friends, incoming, dismissed, hidden, now])

  if (suggestions.length === 0) return null

  return (
    <section aria-labelledby="msg-suggestions-title" className="mt-2 border-t pt-3">
      <h2 id="msg-suggestions-title" className="flex items-center gap-1.5 px-4 pb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
        <UserPlus className="size-3.5" /> Sugestões para si
      </h2>
      <ul>
        {suggestions.map((u) => (
          <li key={u.uid} className="flex items-center gap-3 px-4 py-2.5">
            <Link href={`/u/${u.username}`} className="shrink-0">
              <Avatar user={u} size={48} online={isUserOnline(u, now)} />
            </Link>
            <Link href={`/u/${u.username}`} className="min-w-0 flex-1">
              <UserName user={u} className="text-[14px] font-semibold" />
              <p className="truncate text-[12px] text-muted-foreground">{u.name || u.category || 'Sugestão para si'}</p>
              <p className="truncate text-[11px] text-muted-foreground">{inactivityLabel(u, now) || 'Novo na WorldChat'}</p>
            </Link>
            <FollowPill target={u} />
            <button
              type="button"
              onClick={() => setDismissed((d) => [...d, u.uid])}
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
              aria-label={`Dispensar sugestão de ${u.username}`}
            >
              <X className="size-[18px]" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function MessagesPage() {
  const { user, profile } = useAuth()
  const router = useRouter()
  const { users } = useAllUsers()
  const { hidden } = useBlockedUsers(user?.uid)
  const { entries, reads, loading } = useUserChats(user?.uid)
  const [newOpen, setNewOpen] = useState(false)
  const [groupOpen, setGroupOpen] = useState(false)
  const [searchGroupsOpen, setSearchGroupsOpen] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const now = usePresenceNow()

  const onlinePeople = useMemo(
    () =>
      Object.values(users)
        .filter((u) => u.uid !== user?.uid && !hidden.has(u.uid) && Boolean(u.username) && isUserOnline(u, now))
        .sort((a, b) => (a.username ?? '').localeCompare(b.username ?? '')),
    [users, user?.uid, hidden, now],
  )

  const isActive = (chat: Chat) =>
    chat.type === 'dm' && Object.keys(chat.members).some((m) => m !== user?.uid && isUserOnline(users[m], now))
  const isUnread = (chat: Chat) => {
    if (!user || !chat.lastSender || chat.lastSender === user.uid || !chat.lastMessage) return false
    const readAt = reads[`chatReads/${chat.id}/${user.uid}`] ?? 0
    return chat.updatedAt > readAt
  }

  const counts = {
    all: entries.length,
    unread: entries.filter((e) => isUnread(e.chat!)).length,
    active: entries.filter((e) => isActive(e.chat!)).length,
    groups: entries.filter((e) => e.chat!.type === 'group').length,
  }
  const shown = entries.filter((e) => {
    const c = e.chat!
    if (filter === 'unread') return isUnread(c)
    if (filter === 'active') return isActive(c)
    if (filter === 'groups') return c.type === 'group'
    return true
  })

  const chips: { key: Filter; label: string; count: number; dot?: boolean }[] = [
    { key: 'all', label: 'Principal', count: counts.all },
    { key: 'unread', label: 'Não lidas', count: counts.unread, dot: counts.unread > 0 },
    { key: 'active', label: 'Ativas', count: counts.active },
    { key: 'groups', label: 'Grupos', count: counts.groups },
  ]

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold">Mensagens</h1>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">Conversas privadas e grupos</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground" aria-live="polite">
            {onlinePeople.length > 0 ? (
              <>
                <span className="size-1.5 rounded-full bg-online" />
                {onlinePeople.length} {onlinePeople.length === 1 ? 'pessoa online agora' : 'pessoas online agora'}
              </>
            ) : (
              'Ninguém online neste momento'
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setSearchGroupsOpen(true)}
            className="flex size-9 items-center justify-center rounded-full text-foreground transition hover:bg-muted active:scale-95"
            aria-label="Pesquisar grupos"
            title="Pesquisar grupos"
          >
            <Search className="size-[21px]" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() => setGroupOpen(true)}
            className="flex size-9 items-center justify-center rounded-full text-foreground transition hover:bg-muted active:scale-95"
            aria-label="Criar novo grupo"
          >
            <Users className="size-[22px]" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="flex size-9 items-center justify-center rounded-full bg-foreground text-background transition hover:bg-foreground/90 active:scale-95"
            aria-label="Nova mensagem"
          >
            <SquarePen className="size-[18px]" />
          </button>
        </div>
      </div>

      <NotesRow people={onlinePeople} />

      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-2.5" role="tablist" aria-label="Filtrar conversas">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            role="tab"
            aria-selected={filter === c.key}
            onClick={() => setFilter(c.key)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition',
              filter === c.key ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted',
            )}
          >
            {c.dot && <span className="size-1.5 rounded-full bg-primary" aria-hidden />}
            {c.label}
            {c.count > 0 && (
              <span className={cn('text-[11px] tabular-nums', filter === c.key ? 'opacity-80' : 'text-muted-foreground')}>{c.count}</span>
            )}
          </button>
        ))}
      </div>

      {filter === 'groups' && (
        <div className="px-4 pb-2.5">
          <button
            type="button"
            onClick={() => setSearchGroupsOpen(true)}
            className="flex h-11 w-full items-center gap-2.5 rounded-full border bg-muted/40 pl-3.5 pr-3 text-left text-[13px] font-medium text-muted-foreground transition hover:border-primary/40 hover:bg-primary/[0.04] hover:text-foreground"
          >
            <Search className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate">Pesquisar grupos na WorldChat para aderir</span>
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
              <Plus className="size-3.5" strokeWidth={2.5} aria-hidden />
            </span>
          </button>
        </div>
      )}

      {filter === 'all' && <AssistantChatRow />}

      {loading && entries.length === 0 ? (
        <Processing label="A carregar conversas..." />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="size-8" strokeWidth={1.5} />}
          title={
            filter === 'unread'
              ? 'Tudo lido'
              : filter === 'active'
                ? 'Ninguém ativo agora'
                : filter === 'groups'
                  ? 'Ainda sem grupos'
                  : 'As suas mensagens'
          }
          text={
            filter === 'unread'
              ? 'Não tem mensagens por ler. Veja todas as conversas em «Principal».'
              : filter === 'active'
                ? 'Quando alguém da sua lista estiver online, aparece aqui. Veja todas as conversas em «Principal».'
                : filter === 'groups'
                  ? 'Pesquise grupos da comunidade WorldChat e adira com um toque, ou crie o seu e partilhe o link.'
                  : 'Envie mensagens privadas ou crie um grupo com amigos.'
          }
          action={
            filter === 'groups' ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setSearchGroupsOpen(true)}
                  className="rounded-full bg-foreground px-4 py-2 text-[13px] font-semibold text-background"
                >
                  Pesquisar grupos
                </button>
                <button
                  type="button"
                  onClick={() => setGroupOpen(true)}
                  className="rounded-full border px-4 py-2 text-[13px] font-semibold transition hover:bg-muted"
                >
                  Criar grupo
                </button>
              </div>
            ) : filter === 'all' ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setGroupOpen(true)}
                  className="rounded-full border px-4 py-2 text-[13px] font-semibold transition hover:bg-muted"
                >
                  Criar grupo
                </button>
                <button
                  type="button"
                  onClick={() => setNewOpen(true)}
                  className="rounded-full bg-foreground px-4 py-2 text-[13px] font-semibold text-background"
                >
                  Enviar mensagem
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setFilter('all')} className="text-sm font-semibold text-primary">
                Ver todas as conversas
              </button>
            )
          }
        />
      ) : (
        <ul className="border-t border-border/60">
          {shown.map((e) => (
            <ChatRow key={e.id} id={e.id} chat={e.chat!} unread={isUnread(e.chat!)} />
          ))}
        </ul>
      )}

      {filter === 'all' && <Suggestions />}

      <div className="h-6" />

      <NewChatModal open={newOpen} onClose={() => setNewOpen(false)} />
      <GroupSearchModal open={searchGroupsOpen} onClose={() => setSearchGroupsOpen(false)} />
      <NewGroupModal
        open={groupOpen}
        onClose={() => setGroupOpen(false)}
        onCreated={(id) => {
          setGroupOpen(false)
          router.push(`/mensagens/${id}`)
        }}
      />
    </div>
  )
}

/** Pinned conversation that opens WorldAI, the verified WorldChat assistant. */
function AssistantChatRow() {
  return (
    <div className="border-t border-border/60">
      <Link href="/assistente" className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-muted/50">
        <span className="relative flex size-[54px] shrink-0 items-center justify-center">
          <AssistantMark className="size-[54px] rounded-full" iconClassName="size-7" />
          <span className="absolute -bottom-0.5 -right-0.5 flex size-[19px] items-center justify-center rounded-full bg-background">
            <VerifiedBadge className="size-[18px]" />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-[14.5px] font-semibold">WorldAI</p>
            <VerifiedBadge className="size-3.5" />
            <span className="rounded-full bg-primary/10 px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-primary">
              IA
            </span>
          </div>
          <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
            Verificada · pergunte o que quiser, até cálculos
          </p>
        </div>
      </Link>
    </div>
  )
}

function ChatRow({ id, chat, unread }: { id: string; chat: Chat; unread: boolean }) {
  const { user } = useAuth()
  const other = chat.type === 'dm' ? (Object.keys(chat.members).find((m) => m !== user?.uid) ?? null) : null
  const { user: otherUser } = useUser(other)
  const { user: lastSender } = useUser(chat.type === 'group' && chat.lastSender && chat.lastSender !== user?.uid ? chat.lastSender : null)
  const { data: deliveredAt } = useRtdb<number>(user ? `chatDelivered/${id}/${user.uid}` : null)
  const { data: typing } = useRtdb<Record<string, number>>(`typing/${id}`)
  const { data: recording } = useRtdb<Record<string, number>>(`recording/${id}`)
  const now = Date.now()
  const pnow = usePresenceNow()
  const typers = Object.entries(typing ?? {}).filter(([u, t]) => u !== user?.uid && Number(t) > now - 7000)
  const recorders = Object.entries(recording ?? {}).filter(([u, t]) => u !== user?.uid && Number(t) > now - 20000)
  const memberCount = Object.keys(chat.members).length

  useEffect(() => {
    if (!user || chat.lastSender === user.uid || !chat.lastSender) return
    if (chat.updatedAt > (deliveredAt ?? 0)) markChatDelivered(id, user.uid)
  }, [chat.lastSender, chat.updatedAt, deliveredAt, id, user])

  const status = recorders.length
    ? chat.type === 'group'
      ? `${recorders.length} a gravar áudio…`
      : 'A gravar áudio…'
    : typers.length
      ? chat.type === 'group'
        ? `${typers.length} a escrever…`
        : 'A escrever…'
      : chat.type === 'dm' && !chat.lastMessage
        ? isUserOnline(otherUser, pnow)
          ? 'Online agora'
          : inactivityLabel(otherUser, pnow) || 'Diga olá'
        : chat.lastMessage || 'Nova conversa'
  const active = Boolean(typers.length || recorders.length)

  return (
    <li>
      <Link
        href={`/mensagens/${id}`}
        className={cn('flex items-center gap-3 px-4 py-2.5 transition hover:bg-muted/50', unread && 'bg-primary/[0.025]')}
      >
        {chat.type === 'group' ? (
          <GroupAvatar chat={chat} size={54} />
        ) : (
          <Avatar user={otherUser} size={54} online={isUserOnline(otherUser, pnow)} />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {chat.type === 'group' ? (
              <p className={cn('truncate text-[14.5px]', unread ? 'font-bold' : 'font-semibold')}>{chat.name}</p>
            ) : (
              <UserName user={otherUser} className={cn('text-[14.5px]', unread ? 'font-bold' : 'font-semibold')} />
            )}
            {chat.type === 'group' && (
              <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{memberCount} membros</span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            <p
              className={cn(
                'truncate text-[13px]',
                active ? 'font-semibold text-primary' : unread ? 'font-semibold text-foreground' : 'text-muted-foreground',
              )}
            >
              {lastSender?.username && <span className="font-semibold text-foreground/85">{lastSender.username}: </span>}
              {status}
              {!active && chat.updatedAt > 0 && (
                <span className="font-normal text-muted-foreground"> · {timeAgo(chat.updatedAt)}</span>
              )}
            </p>
            {unread && <span className="ml-auto size-2.5 shrink-0 rounded-full bg-primary" aria-label="Mensagem não lida" />}
          </div>
        </div>
      </Link>
    </li>
  )
}

function NewChatModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth()
  const { users } = useAllUsers()
  const { hidden } = useBlockedUsers(user?.uid)
  const router = useRouter()
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const now = usePresenceNow()

  useEffect(() => {
    if (open) setQ('')
  }, [open])

  const list = Object.values(users)
    .filter(
      (u) =>
        u.uid !== user?.uid &&
        !hidden.has(u.uid) &&
        Boolean(u.username) &&
        (!q || u.username.includes(q.toLowerCase().replace(/^@/, '')) || u.name?.toLowerCase().includes(q.toLowerCase())),
    )
    .sort((a, b) => Number(isUserOnline(b, now)) - Number(isUserOnline(a, now)))

  async function start(uid: string) {
    if (!user || busy) return
    setBusy(uid)
    try {
      const id = await openDM(user.uid, uid)
      onClose()
      router.push(`/mensagens/${id}`)
    } catch (err) {
      toast.error((err as Error)?.message || 'Não foi possível abrir a conversa.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Nova mensagem">
      <div className="flex flex-col gap-3 p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <label className="sr-only" htmlFor="new-chat-q">
            Pesquisar pessoas
          </label>
          <input
            id="new-chat-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Pesquisar pessoas..."
            className="h-10 w-full rounded-xl bg-muted pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <ul className="flex max-h-80 flex-col overflow-y-auto">
          {list.map((u) => (
            <li key={u.uid}>
              <button
                type="button"
                onClick={() => start(u.uid)}
                disabled={busy === u.uid}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-muted disabled:opacity-60"
              >
                <Avatar user={u} size={42} online={isUserOnline(u, now)} />
                <span className="min-w-0 flex-1">
                  <UserName user={u} className="text-sm" />
                  <span className="block truncate text-[11px] text-muted-foreground">{inactivityLabel(u, now) || u.name}</span>
                </span>
                <MessageCircle className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">Ninguém encontrado.</li>}
        </ul>
      </div>
    </Modal>
  )
}
