'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeftRight, Check, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  MAX_ACCOUNTS,
  addAccount,
  forgetSavedAccount,
  savedAccounts,
  switchAccount,
  updateSavedAccount,
  type SavedAccount,
} from '@/lib/accounts'
import { useAuth } from '@/lib/auth-context'
import { Avatar } from './avatar'
import { Modal, Spinner } from './modal'

const field =
  'h-11 w-full rounded-xl border bg-muted/50 px-3 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary focus:bg-background'

export function AccountSwitcher() {
  const { user, profile } = useAuth()
  const router = useRouter()
  const [accounts, setAccounts] = useState<SavedAccount[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)

  const refresh = () => setAccounts(savedAccounts())

  useEffect(() => {
    if (!user) return
    if (profile) {
      updateSavedAccount(user.uid, {
        name: profile.name,
        username: profile.username,
        avatar: profile.avatar,
        email: profile.email || user.email,
      })
    }
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, profile?.username, profile?.name, profile?.avatar])

  const others = accounts.filter((account) => account.uid !== user?.uid)

  async function switchTo(uid: string) {
    if (busy) return
    setBusy(uid)
    try {
      await switchAccount(uid)
      toast.success('Conta alterada.')
      router.refresh()
    } catch (err) {
      toast.error((err as Error)?.message || 'Não foi possível trocar de conta.')
      refresh()
    } finally {
      setBusy(null)
    }
  }

  function remove(account: SavedAccount) {
    if (busy) return
    forgetSavedAccount(account.uid)
    refresh()
    toast(`@${account.username || account.email} removida deste dispositivo.`)
  }

  function openAdd() {
    setIdentifier('')
    setPassword('')
    setError('')
    setOpen(true)
  }

  async function submitAdd(e: FormEvent) {
    e.preventDefault()
    if (adding) return
    if (!identifier.trim() || !password) return setError('Escreva o email ou nome de utilizador e a palavra-passe.')
    setAdding(true)
    setError('')
    try {
      await addAccount(identifier, password)
      setOpen(false)
      setIdentifier('')
      setPassword('')
      toast.success('Conta adicionada e ativada.')
      router.refresh()
    } catch (err) {
      setError((err as Error)?.message || 'Não foi possível adicionar essa conta.')
    } finally {
      setAdding(false)
    }
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="accounts-title">
      <div>
        <h2 id="accounts-title" className="font-display text-lg font-semibold">
          Contas
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Mantenha até 2 contas neste dispositivo e alterne entre elas sem escrever a palavra-passe todas as vezes.
        </p>
      </div>

      <ul className="flex flex-col divide-y rounded-2xl border">
        <li className="flex items-center gap-3 p-3.5">
          <Avatar user={profile} size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {profile?.username ? `@${profile.username}` : profile?.name || user?.email}
            </p>
            <p className="truncate text-xs text-muted-foreground">{profile?.email || user?.email}</p>
          </div>
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
            <Check className="size-3" aria-hidden /> Conta atual
          </span>
        </li>
        {others.map((account) => (
          <li key={account.uid} className="flex items-center gap-3 p-3.5">
            <Avatar
              user={{ name: account.name ?? '', username: account.username ?? '', avatar: account.avatar }}
              size={44}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {account.username ? `@${account.username}` : account.name || account.email}
              </p>
              <p className="truncate text-xs text-muted-foreground">{account.email}</p>
            </div>
            <button
              type="button"
              onClick={() => switchTo(account.uid)}
              disabled={busy !== null}
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-foreground px-3.5 py-1.5 text-xs font-semibold text-background transition hover:bg-foreground/90 disabled:opacity-60"
            >
              {busy === account.uid ? <Spinner className="size-3.5" /> : <ArrowLeftRight className="size-3.5" aria-hidden />}
              Trocar
            </button>
            <button
              type="button"
              onClick={() => remove(account)}
              disabled={busy !== null}
              aria-label={`Remover ${account.email} deste dispositivo`}
              title="Remover do dispositivo"
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-destructive disabled:opacity-60"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>

      {accounts.length < MAX_ACCOUNTS ? (
        <button
          type="button"
          onClick={openAdd}
          className="flex h-11 items-center justify-center gap-2 rounded-xl border border-dashed text-sm font-semibold transition hover:bg-muted"
        >
          <Plus className="size-4" aria-hidden /> Adicionar outra conta
        </button>
      ) : (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Atingiu o limite de 2 contas neste dispositivo. Remova uma conta para adicionar outra.
        </p>
      )}

      <Modal
        open={open}
        onClose={() => {
          if (!adding) setOpen(false)
        }}
        title="Adicionar conta"
      >
        <form onSubmit={submitAdd} className="flex flex-col gap-4 p-5">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Entre na segunda conta. A conta atual fica guardada neste dispositivo para poder voltar a ela quando quiser.
          </p>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Email ou nome de utilizador
            <input
              className={field}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
              placeholder="o.seu@email.com"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Palavra-passe
            <input
              className={field}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          {error && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={adding}
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-foreground text-sm font-bold text-background transition hover:bg-foreground/90 disabled:opacity-60"
          >
            {adding ? <Spinner className="size-4" /> : <ArrowLeftRight className="size-4" aria-hidden />}
            {adding ? 'A entrar...' : 'Adicionar e mudar'}
          </button>
        </form>
      </Modal>
    </section>
  )
}
