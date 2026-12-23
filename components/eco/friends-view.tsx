'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Check, MessageCircle, Search, UserMinus, UserPlus, Users, X } from 'lucide-react'
import { acceptFriendRequest, declineFriendRequest, openDM, removeFriend } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useBlockedUsers } from '@/lib/blocks'
import { ACCOUNT_TYPES, accountTypeOf } from '@/lib/constants'
import { useAllUsers, useRtdb } from '@/lib/hooks'
import { inactivityLabel, isUserOnline, usePresenceNow } from '@/lib/presence'
import type { FriendRequest, UserProfile } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from './avatar'
import { FollowPill } from './follow-button'
import { EmptyState, Processing } from './modal'

type Tab = 'suggestions' | 'requests' | 'friends' | 'following'

export function FriendsView() {
  const { user, profile } = useAuth()
  const router = useRouter()
  const { users, loading } = useAllUsers()
  const { hidden } = useBlockedUsers(user?.uid)
  const { data: friends } = useRtdb<Record<string, number>>(user ? `friends/${user.uid}` : null)
  const { data: incoming } = useRtdb<Record<string, FriendRequest>>(user ? `friendRequests/${user.uid}` : null)
  const { data: allRequests } = useRtdb<Record<string, Record<string, FriendRequest>>>('friendRequests')
  const { data: following } = useRtdb<Record<string, number>>(user ? `following/${user.uid}` : null)
  const [tab, setTab] = useState<Tab>('suggestions')
  const [q, setQ] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [autoPicked, setAutoPicked] = useState(false)
  const now = usePresenceNow()

  const accountType = accountTypeOf(profile)
  const isPersonal = accountType === 'personal'
  const me = user?.uid

  const requestUids = useMemo(() => Object.keys(incoming ?? {}), [incoming])
  const friendUids = useMemo(() => Object.keys(friends ?? {}), [friends])
  const followingUids = useMemo(() => Object.keys(following ?? {}), [following])

  useEffect(() => {
    if (!autoPicked && isPersonal && requestUids.length > 0) {
      setTab('requests')
      setAutoPicked(true)
    }
  }, [autoPicked, isPersonal, requestUids.length])

  const suggestions = useMemo(() => {
    if (!me) return []
    return Object.values(users)
      .filter((u) => {
        if (u.uid === me || !u.username || hidden.has(u.uid)) return false
        if (friends?.[u.uid] || incoming?.[u.uid] || allRequests?.[u.uid]?.[me]) return false
        if (!isPersonal && following?.[u.uid]) return false
        return true
      })
      .sort((a, b) => Number(isUserOnline(b, now)) - Number(isUserOnline(a, now)) || Number(Boolean(b.category)) - Number(Boolean(a.category)))
      .slice(0, 24)
  }, [users, me, friends, incoming, allRequests, following, isPersonal, hidden, now])

  const term = q.trim().toLowerCase()
  const matches = (u?: UserProfile | null) =>
    Boolean(u) && (!term || u!.username?.toLowerCase().includes(term) || u!.name?.toLowerCase().includes(term))

  const requestUsers = requestUids.map((uid) => users[uid]).filter(matches)
  const friendUsers = friendUids.map((uid) => users[uid]).filter(matches)
  const followingUsers = followingUids.map((uid) => users[uid]).filter(matches)
  const suggestionUsers = suggestions.filter(matches)

  const tabs: { id: Tab; label: string; count?: number }[] = isPersonal
    ? [
        { id: 'suggestions', label: 'Sugestões' },
        { id: 'requests', label: 'Pedidos', count: requestUids.length },
        { id: 'friends', label: 'Amigos', count: friendUids.length },
      ]
    : [
        { id: 'suggestions', label: 'Sugestões' },
        { id: 'following', label: 'A seguir', count: followingUids.length },
      ]

  async function message(uid: string) {
    if (!me) return
    try {
      const id = await openDM(me, uid)
      router.push(`/mensagens/${id}`)
    } catch (err) {
      toast.error((err as Error)?.message || 'Não foi possível abrir a conversa.')
    }
  }

  async function accept(fromUid: string) {
    if (!me) return
    setBusyId(fromUid)
    try {
      await acceptFriendRequest(me, fromUid)
      toast.success(`Agora é amigo de @${users[fromUid]?.username ?? 'utilizador'}.`)
    } catch {
      toast.error('Não foi possível aceitar o pedido.')
    } finally {
      setBusyId(null)
    }
  }

  async function decline(fromUid: string) {
    if (!me) return
    setBusyId(fromUid)
    try {
      await declineFriendRequest(me, fromUid)
    } catch {
      toast.error('Não foi possível recusar o pedido.')
    } finally {
      setBusyId(null)
    }
  }

  async function unfriend(uid: string) {
    if (!me) return
    setBusyId(uid)
    try {
      await removeFriend(me, uid)
      toast.success('Amizade removida.')
    } catch {
      toast.error('Não foi possível remover.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold">{isPersonal ? 'Amigos' : 'A sua rede'}</h1>
        <p className="text-sm text-muted-foreground">
          {isPersonal
            ? 'Adicione amigos com pedidos de amizade e descubra pessoas sugeridas para si.'
            : 'Na conta profissional as pessoas seguem-no sem pedido. Descubra quem pode gostar do seu conteúdo.'}
        </p>
      </header>

      {!isPersonal && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-muted/40 px-4 py-3 text-sm">
          <span className="flex items-center gap-2 text-muted-foreground">
            <Users className="size-4 shrink-0 text-primary" />
            Está na {ACCOUNT_TYPES.professional.label.toLowerCase()}.
          </span>
          <Link href="/definicoes" className="font-semibold text-primary hover:underline">
            Mudar tipo de conta
          </Link>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <label className="sr-only" htmlFor="friends-q">
          Pesquisar pessoas
        </label>
        <input
          id="friends-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Pesquisar por nome ou @utilizador"
          className="h-11 w-full rounded-xl border bg-muted/40 pl-10 pr-3 text-sm outline-none transition focus:border-primary focus:bg-background"
        />
      </div>

      <div className="no-scrollbar flex gap-2 overflow-x-auto" role="tablist" aria-label="Secções de amigos">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-semibold transition',
              tab === t.id ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted',
            )}
          >
            {t.label}
            {typeof t.count === 'number' && t.count > 0 && (
              <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', tab === t.id ? 'bg-background/20' : 'bg-primary/10 text-primary')}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <Processing label="A carregar pessoas..." />
      ) : tab === 'suggestions' ? (
        suggestionUsers.length === 0 ? (
          <EmptyState
            icon={<UserPlus className="size-8" strokeWidth={1.5} />}
            title={term ? 'Ninguém encontrado' : 'Sem sugestões por agora'}
            text={term ? 'Tente outro nome ou nome de utilizador.' : 'Já está ligado a todas as pessoas da WorldChat. Volte mais tarde.'}
          />
        ) : (
          <ul className="flex flex-col divide-y rounded-2xl border">
            {suggestionUsers.map((u) => (
              <li key={u.uid} className="flex items-center gap-3 p-3.5">
                <Link href={`/u/${u.username}`} className="shrink-0">
                  <Avatar user={u} size={48} online={isUserOnline(u, now)} />
                </Link>
                <Link href={`/u/${u.username}`} className="min-w-0 flex-1">
                  <UserName user={u} className="text-sm" />
                  <p className="truncate text-xs text-muted-foreground">{u.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {u.category ? `${u.category} · ` : ''}
                    {inactivityLabel(u, now) || 'Novo na WorldChat'}
                  </p>
                </Link>
                <FollowPill target={u} />
              </li>
            ))}
          </ul>
        )
      ) : tab === 'requests' ? (
        requestUsers.length === 0 ? (
          <EmptyState icon={<Users className="size-8" strokeWidth={1.5} />} title="Sem pedidos pendentes" text="Quando alguém lhe enviar um pedido de amizade, aparece aqui." />
        ) : (
          <ul className="flex flex-col divide-y rounded-2xl border">
            {requestUsers.map((u) => (
              <li key={u.uid} className="flex items-center gap-3 p-3.5">
                <Link href={`/u/${u.username}`} className="shrink-0">
                  <Avatar user={u} size={48} online={isUserOnline(u, now)} />
                </Link>
                <Link href={`/u/${u.username}`} className="min-w-0 flex-1">
                  <UserName user={u} className="text-sm" />
                  <p className="truncate text-xs text-muted-foreground">{u.name}</p>
                </Link>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => accept(u.uid)}
                    disabled={busyId === u.uid}
                    className="flex h-8 items-center gap-1 rounded-full bg-primary px-3 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
                  >
                    <Check className="size-3.5" /> Aceitar
                  </button>
                  <button
                    onClick={() => decline(u.uid)}
                    disabled={busyId === u.uid}
                    className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground transition hover:bg-muted/70 hover:text-foreground disabled:opacity-50"
                    aria-label={`Recusar pedido de ${u.username}`}
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : tab === 'friends' ? (
        friendUsers.length === 0 ? (
          <EmptyState
            icon={<Users className="size-8" strokeWidth={1.5} />}
            title={term ? 'Ninguém encontrado' : 'Ainda sem amigos'}
            text={term ? 'Tente outro nome.' : 'Envie pedidos a partir das sugestões para começar a sua rede.'}
          />
        ) : (
          <ul className="flex flex-col divide-y rounded-2xl border">
            {friendUsers.map((u) => (
              <li key={u.uid} className="flex items-center gap-3 p-3.5">
                <Link href={`/u/${u.username}`} className="shrink-0">
                  <Avatar user={u} size={48} online={isUserOnline(u, now)} />
                </Link>
                <Link href={`/u/${u.username}`} className="min-w-0 flex-1">
                  <UserName user={u} className="text-sm" />
                  <p className="truncate text-xs text-muted-foreground">{inactivityLabel(u, now) || u.name}</p>
                </Link>
                <button
                  onClick={() => message(u.uid)}
                  className="flex size-9 items-center justify-center rounded-full bg-muted transition hover:bg-muted/70"
                  aria-label={`Enviar mensagem a ${u.username}`}
                >
                  <MessageCircle className="size-4" />
                </button>
                <button
                  onClick={() => unfriend(u.uid)}
                  disabled={busyId === u.uid}
                  className="flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                  aria-label={`Remover ${u.username} dos amigos`}
                >
                  <UserMinus className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )
      ) : followingUsers.length === 0 ? (
        <EmptyState icon={<Users className="size-8" strokeWidth={1.5} />} title={term ? 'Ninguém encontrado' : 'Ainda não segue ninguém'} text="Use as sugestões para seguir criadores e contas profissionais." />
      ) : (
        <ul className="flex flex-col divide-y rounded-2xl border">
          {followingUsers.map((u) => (
            <li key={u.uid} className="flex items-center gap-3 p-3.5">
              <Link href={`/u/${u.username}`} className="shrink-0">
                <Avatar user={u} size={48} online={isUserOnline(u, now)} />
              </Link>
              <Link href={`/u/${u.username}`} className="min-w-0 flex-1">
                <UserName user={u} className="text-sm" />
                <p className="truncate text-xs text-muted-foreground">{u.category || u.name}</p>
              </Link>
              <FollowPill target={u} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
