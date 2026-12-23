'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { Ban, Search, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { toggleBlock, usernameKey } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useBlockedUsers } from '@/lib/blocks'
import { useAllUsers } from '@/lib/hooks'
import type { UserProfile } from '@/lib/types'
import { Avatar, UserName } from './avatar'
import { Spinner } from './modal'

export function BlockedAccountsSettings() {
  const { user } = useAuth()
  const { users } = useAllUsers()
  const { blocked } = useBlockedUsers(user?.uid)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  const list = useMemo(
    () =>
      Object.entries(blocked)
        .map(([uid, at]) => ({ uid, at, profile: users[uid] }))
        .filter((item): item is { uid: string; at: number; profile: UserProfile } => Boolean(item.profile))
        .sort((a, b) => b.at - a.at),
    [blocked, users],
  )

  async function unblock(target: UserProfile) {
    if (!user || busy) return
    setBusy(target.uid)
    try {
      await toggleBlock(user.uid, target.uid, false)
      toast.success(`@${target.username} foi desbloqueado.`)
    } catch {
      toast.error('Não foi possível desbloquear esta conta.')
    } finally {
      setBusy(null)
    }
  }

  async function blockByHandle(e: FormEvent) {
    e.preventDefault()
    if (!user || busy) return
    const key = usernameKey(query.trim().replace(/^@/, ''))
    if (!key) return setError('Escreva o nome de utilizador da conta que quer bloquear.')
    const target = Object.values(users).find((u) => usernameKey(u.username ?? '') === key)
    if (!target) return setError('Não encontrámos essa conta. Verifique o nome de utilizador.')
    if (target.uid === user.uid) return setError('Não pode bloquear a sua própria conta.')
    setBusy(target.uid)
    setError('')
    try {
      await toggleBlock(user.uid, target.uid, true)
      setQuery('')
      toast.success(`@${target.username} foi bloqueado.`)
    } catch {
      toast.error('Não foi possível bloquear esta conta.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="blocked-accounts-title">
      <div>
        <h2 id="blocked-accounts-title" className="font-display text-lg font-semibold">
          Contas bloqueadas
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          As contas bloqueadas não veem as suas publicações nem histórias, não podem comentar e não conseguem enviar-lhe
          mensagens. Também deixa de ver o conteúdo dessas contas.
        </p>
      </div>

      <form onSubmit={blockByHandle} className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <label className="sr-only" htmlFor="block-username">
            Nome de utilizador para bloquear
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            id="block-username"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              if (error) setError('')
            }}
            placeholder="@nome.de.utilizador"
            autoComplete="off"
            className="h-11 w-full rounded-xl border bg-muted/50 pl-10 pr-3 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary focus:bg-background"
          />
        </div>
        <button
          type="submit"
          disabled={Boolean(busy)}
          className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-sm font-semibold text-background transition hover:bg-foreground/90 disabled:opacity-60"
        >
          <Ban className="size-4" aria-hidden />
          Bloquear conta
        </button>
      </form>
      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}

      {list.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
          <ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden />
          Ainda não bloqueou nenhuma conta.
        </div>
      ) : (
        <ul className="flex flex-col divide-y rounded-2xl border">
          {list.map(({ uid, profile }) => (
            <li key={uid} className="flex items-center gap-3 p-3.5">
              <Avatar user={profile} size={42} />
              <div className="min-w-0 flex-1">
                <UserName user={profile} className="text-sm" />
                <p className="truncate text-xs text-muted-foreground">{profile.name || 'Conta WorldChat'}</p>
              </div>
              <button
                type="button"
                onClick={() => unblock(profile)}
                disabled={busy === uid}
                className="flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition hover:bg-muted disabled:opacity-60"
              >
                {busy === uid ? <Spinner className="size-3.5" /> : null}
                Desbloquear
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
