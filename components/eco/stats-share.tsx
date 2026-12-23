'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Eye, Heart, Image as ImageIcon, MessageCircle, Send, Share2, TrendingUp, Users } from 'lucide-react'
import { addComment, sendMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { formatCount, postKind } from '@/lib/constants'
import { encodeStatsToken, fullStats, type SharedStats } from '@/lib/stats-share'
import { useAllUsers, usePosts, useUserChats } from '@/lib/hooks'
import type { PostStats } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar } from './avatar'
import { Modal, Spinner } from './modal'

/** Compact, self-contained creator stats card used inside chat bubbles and comments. */
export function StatsShareCard({
  stats,
  username,
  className,
}: {
  stats: SharedStats
  username?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'on-stage relative w-[264px] max-w-full overflow-hidden rounded-[20px] text-background shadow-[0_14px_34px_-18px_rgba(11,26,26,0.7)]',
        className,
      )}
    >
      <div aria-hidden className="absolute inset-0 post-text-surface" />
      <div className="relative flex flex-col gap-3 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] opacity-80">
            <TrendingUp className="size-3.5" aria-hidden /> Estatísticas
          </span>
          <span className="rounded-full bg-background/15 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em] backdrop-blur">
            WorldChat
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-background/12 px-3 py-2.5 backdrop-blur">
            <span className="flex items-center gap-1 text-[10px] font-semibold opacity-80">
              <Eye className="size-3" aria-hidden /> Visualizações
            </span>
            <span className="mt-1 block font-display text-[22px] font-bold leading-none tracking-tight tabular-nums">
              {formatCount(stats.views)}
            </span>
          </div>
          <div className="rounded-2xl bg-background/12 px-3 py-2.5 backdrop-blur">
            <span className="flex items-center gap-1 text-[10px] font-semibold opacity-80">
              <Users className="size-3" aria-hidden /> Seguidores
            </span>
            <span className="mt-1 block font-display text-[22px] font-bold leading-none tracking-tight tabular-nums">
              {formatCount(stats.followers)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] font-semibold">
          <span className="flex items-center gap-1 tabular-nums">
            <Heart className="size-3.5" aria-hidden /> {formatCount(stats.likes)}
            <span className="font-normal opacity-70">reações</span>
          </span>
          <span className="flex items-center gap-1 tabular-nums">
            <MessageCircle className="size-3.5" aria-hidden /> {formatCount(stats.comments)}
            <span className="font-normal opacity-70">comentários</span>
          </span>
          <span className="flex items-center gap-1 tabular-nums">
            <ImageIcon className="size-3.5" aria-hidden /> {formatCount(stats.posts)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-background/15 pt-2 text-[10.5px] opacity-85">
          <span className="truncate">{username ? `@${username}` : 'Resumo do criador'}</span>
          <span className="shrink-0 font-display font-bold">As minhas estatísticas</span>
        </div>
      </div>
    </div>
  )
}

/**
 * Sheet that sends the signed-in person's stats card into one of their chats or
 * as a comment on a recent publication.
 */
export function StatsShareModal({
  open,
  onClose,
  stats,
  username,
}: {
  open: boolean
  onClose: () => void
  stats: Partial<PostStats>
  username?: string
}) {
  const { user } = useAuth()
  const { entries } = useUserChats(user?.uid ?? null, 30)
  const { posts } = usePosts(40)
  const { users } = useAllUsers()
  const [tab, setTab] = useState<'chats' | 'posts'>('chats')
  const [busy, setBusy] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const clean = fullStats(stats)
  const token = encodeStatsToken(clean)

  async function shareToChat(chatId: string, members: string[], label: string) {
    if (!user || busy) return
    setBusy(chatId)
    try {
      await sendMessage(chatId, user.uid, { text: token }, members)
      setDone(`Enviado para ${label}`)
      toast.success('Estatísticas partilhadas no chat!')
      onClose()
    } catch {
      toast.error('Não foi possível partilhar as estatísticas.')
    } finally {
      setBusy(null)
    }
  }

  async function shareToPost(postId: string, label: string) {
    if (!user || busy) return
    setBusy(postId)
    try {
      await addComment(postId, user.uid, token)
      setDone(`Comentado em ${label}`)
      toast.success('Estatísticas partilhadas nos comentários!')
      onClose()
    } catch {
      toast.error('Não foi possível partilhar as estatísticas.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Partilhar estatísticas" className="sm:max-w-md">
      <div className="flex max-h-[72dvh] flex-col gap-3 overflow-hidden px-4 pb-4 pt-3">
        <div className="flex justify-center rounded-2xl bg-muted/50 p-3">
          <StatsShareCard stats={clean} username={username} />
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1" role="tablist" aria-label="Onde partilhar">
          {(
            [
              ['chats', 'Nos chats', MessageCircle],
              ['posts', 'Nos comentários', Send],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                'flex h-9 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition',
                tab === id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="size-3.5" aria-hidden /> {label}
            </button>
          ))}
        </div>

        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto" role="tabpanel">
          {tab === 'chats' ? (
            entries.length === 0 ? (
              <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                Ainda não tem conversas. Abra uma conversa e partilhe por lá.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {entries.map(({ id, chat }) => {
                  const members = Object.keys(chat.members)
                  const otherUid = chat.type === 'dm' ? members.find((member) => member !== user?.uid) : null
                  const other = otherUid ? users[otherUid] : null
                  const label = chat.type === 'group' ? chat.name || 'Grupo' : other?.username ? `@${other.username}` : 'Conversa'
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => void shareToChat(id, members, label)}
                        className="flex w-full items-center gap-3 rounded-2xl border border-border/70 px-3 py-2.5 text-left transition hover:border-primary/40 hover:bg-primary/[0.04] disabled:opacity-60"
                      >
                        {chat.type === 'group' ? (
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <Users className="size-5" aria-hidden />
                          </span>
                        ) : (
                          <Avatar user={other} size={40} />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{label}</span>
                          <span className="block truncate text-[11px] text-muted-foreground">
                            {chat.type === 'group'
                              ? `Grupo · ${members.length} ${members.length === 1 ? 'membro' : 'membros'}`
                              : 'Mensagem privada'}
                          </span>
                        </span>
                        {busy === id ? (
                          <Spinner className="size-4 text-primary" />
                        ) : (
                          <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
                            <Share2 className="size-3" aria-hidden /> Enviar
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )
          ) : posts.length === 0 ? (
            <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              Ainda não há publicações para comentar.
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {posts.slice(0, 24).map((post) => {
                const owner = users[post.uid]
                const kind = postKind(post)
                const preview =
                  kind === 'balance'
                    ? 'Publicação de saldo'
                    : kind === 'stats'
                      ? 'Estatísticas publicadas'
                      : post.caption?.trim() || (kind === 'video' ? 'Reel' : kind === 'image' ? 'Foto' : 'Publicação')
                const label = owner?.username ? `@${owner.username}` : 'publicação'
                return (
                  <li key={post.id}>
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => void shareToPost(post.id, label)}
                      className="flex w-full items-center gap-3 rounded-2xl border border-border/70 px-3 py-2.5 text-left transition hover:border-primary/40 hover:bg-primary/[0.04] disabled:opacity-60"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
                        {post.mediaUrl && kind === 'image' ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={post.mediaUrl} alt="" className="size-full object-cover" />
                        ) : kind === 'video' ? (
                          <ImageIcon className="size-4 text-muted-foreground" aria-hidden />
                        ) : (
                          <span className="font-display text-sm font-bold text-muted-foreground">
                            {(owner?.username ?? preview).slice(0, 1).toUpperCase()}
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{preview}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">Publicação de {label}</span>
                      </span>
                      {busy === post.id ? (
                        <Spinner className="size-4 text-primary" />
                      ) : (
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
                          <MessageCircle className="size-3" aria-hidden /> Comentar
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {done && <p className="sr-only" role="status">{done}</p>}
      </div>
    </Modal>
  )
}
