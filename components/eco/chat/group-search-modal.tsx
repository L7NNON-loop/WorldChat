'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, MessageCircle, Search, Users } from 'lucide-react'
import { toast } from 'sonner'
import { joinGroup } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useRtdb } from '@/lib/hooks'
import type { Chat } from '@/lib/types'
import { cn } from '@/lib/utils'
import { GroupAvatar } from '../group-invite'
import { Modal, Processing } from '../modal'

/**
 * Search every group on WorldChat by name or description and join it without
 * needing an invite link. Groups the person already belongs to are listed first.
 */
export function GroupSearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const { user } = useAuth()
  const { data: chats, loading } = useRtdb<Record<string, Chat>>(open && user ? 'chats' : null)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (open) setQ('')
  }, [open])

  const groups = useMemo(() => {
    const all = Object.entries(chats ?? {})
      .filter(([, c]) => c?.type === 'group')
      .map(([id, c]) => ({ ...c, id: c.id || id }))
    const term = q.trim().toLowerCase().replace(/^#/, '')
    const matched = term
      ? all.filter(
          (c) =>
            (c.name ?? '').toLowerCase().includes(term) || (c.description ?? '').toLowerCase().includes(term),
        )
      : all
    return matched.sort(
      (a, b) =>
        Number(Boolean(user && a.members?.[user.uid])) - Number(Boolean(user && b.members?.[user.uid])) ||
        Object.keys(b.members ?? {}).length - Object.keys(a.members ?? {}).length ||
        (a.name ?? '').localeCompare(b.name ?? ''),
    )
  }, [chats, q, user])

  async function join(chat: Chat) {
    if (!user || busy) return
    setBusy(chat.id)
    try {
      const joined = await joinGroup(chat.id, user.uid, 'search')
      toast.success(joined ? `Entrou no grupo «${chat.name ?? 'Grupo'}».` : `Bem-vindo de volta a «${chat.name ?? 'Grupo'}».`)
      onClose()
      router.push(`/mensagens/${chat.id}`)
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível aderir ao grupo.')
    } finally {
      setBusy(null)
    }
  }

  function openGroup(id: string) {
    onClose()
    router.push(`/mensagens/${id}`)
  }

  const hasChats = Object.keys(chats ?? {}).length > 0

  return (
    <Modal open={open} onClose={onClose} title="Pesquisar grupos">
      <div className="flex flex-col gap-3 p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <label className="sr-only" htmlFor="search-groups-q">
            Pesquisar grupos
          </label>
          <input
            id="search-groups-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Nome ou descrição do grupo..."
            enterKeyHint="search"
            autoComplete="off"
            autoFocus
            className="h-11 w-full rounded-xl bg-muted pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <p className="flex items-center gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
          <Users className="size-3.5 shrink-0" aria-hidden />
          {q.trim()
            ? groups.length === 0
              ? 'Nenhum grupo corresponde à pesquisa'
              : `${groups.length} ${groups.length === 1 ? 'grupo encontrado' : 'grupos encontrados'}`
            : `Todos os grupos da WorldChat · ${groups.length}`}
        </p>

        {loading && !hasChats ? (
          <Processing label="A carregar grupos..." />
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-5 py-10 text-center">
            <Users className="size-7 text-muted-foreground" strokeWidth={1.5} aria-hidden />
            <p className="text-sm font-semibold">{q.trim() ? 'Nenhum grupo encontrado' : 'Ainda sem grupos'}</p>
            <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
              {q.trim()
                ? 'Tente outro nome ou descrição. Também pode criar um grupo e convidar as pessoas com o link.'
                : 'Quando alguém criar um grupo na WorldChat, aparece aqui para todos aderirem.'}
            </p>
          </div>
        ) : (
          <ul className="flex max-h-[52dvh] flex-col gap-1 overflow-y-auto">
            {groups.map((chat) => {
              const isMember = Boolean(user && chat.members?.[user.uid])
              const memberCount = Object.keys(chat.members ?? {}).length
              return (
                <li
                  key={chat.id}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl border p-2.5',
                    isMember ? 'border-primary/25 bg-primary/[0.04]' : 'border-transparent hover:bg-muted/60',
                  )}
                >
                  <GroupAvatar chat={chat} size={46} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{chat.name || 'Grupo'}</p>
                    <p className="truncate text-[11.5px] text-muted-foreground">
                      {memberCount === 1 ? '1 membro' : `${memberCount} membros`}
                      {chat.description ? ` · ${chat.description}` : ''}
                    </p>
                  </div>
                  {isMember ? (
                    <button
                      type="button"
                      onClick={() => openGroup(chat.id)}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-[12px] font-semibold transition hover:bg-muted active:scale-95"
                    >
                      <MessageCircle className="size-3.5" aria-hidden /> Abrir
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => join(chat)}
                      disabled={busy !== null}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[12px] font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95 disabled:opacity-60"
                    >
                      {busy === chat.id && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
                      Aderir
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Modal>
  )
}
