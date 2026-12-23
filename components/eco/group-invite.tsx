'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Loader2, Lock, Users } from 'lucide-react'
import { toast } from 'sonner'
import { joinGroup } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { groupInvitePath, isGroupId } from '@/lib/group-link'
import { useRtdb, useUser } from '@/lib/hooks'
import type { Chat } from '@/lib/types'
import { cn } from '@/lib/utils'

export function GroupAvatar({
  chat,
  size = 48,
  className,
}: {
  chat?: Pick<Chat, 'photo' | 'name'> | null
  size?: number
  className?: string
}) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-primary',
        className,
      )}
      style={{ width: size, height: size }}
    >
      {chat?.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={chat.photo} alt="" className="size-full object-cover" />
      ) : (
        <Users style={{ width: size * 0.46, height: size * 0.46 }} strokeWidth={1.8} aria-hidden />
      )}
    </span>
  )
}

type Variant = 'card' | 'mine' | 'theirs'

/**
 * WhatsApp-style invite preview for an ecoChat group link. Reads the group in
 * realtime so the name, photo and member count stay current, and lets the
 * viewer join straight from the preview.
 */
export function GroupInviteCard({
  groupId,
  variant = 'card',
  full = false,
  className,
}: {
  groupId: string
  variant?: Variant
  full?: boolean
  className?: string
}) {
  const router = useRouter()
  const { user, profile } = useAuth()
  const valid = isGroupId(groupId)
  const { data: chat, loading } = useRtdb<Chat>(valid ? `chats/${groupId}` : null)
  const { user: admin } = useUser(chat?.type === 'group' ? chat.createdBy : null)
  const [busy, setBusy] = useState(false)

  const tone =
    variant === 'mine'
      ? 'border-primary-foreground/25 bg-primary-foreground/15 text-primary-foreground'
      : variant === 'theirs'
        ? 'border-border bg-background text-foreground'
        : 'border-border bg-card text-card-foreground shadow-sm'

  if (!valid || (!loading && (!chat || chat.type !== 'group'))) {
    return (
      <div className={cn('flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-xs', tone, className)}>
        <Lock className="size-4 shrink-0 opacity-70" aria-hidden />
        <span>Este link de grupo não é válido ou o grupo já não existe.</span>
      </div>
    )
  }

  if (!chat) {
    return (
      <div className={cn('flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-xs', tone, className)}>
        <Loader2 className="size-4 shrink-0 animate-spin opacity-70" aria-hidden />
        <span>A carregar convite…</span>
      </div>
    )
  }

  const memberCount = Object.keys(chat.members ?? {}).length
  const isMember = Boolean(user && chat.members?.[user.uid])
  const canJoin = Boolean(user && profile?.onboarded !== false && profile?.username)

  async function join() {
    if (busy) return
    if (!user || !canJoin) {
      router.push(groupInvitePath(groupId))
      return
    }
    setBusy(true)
    try {
      await joinGroup(groupId, user.uid)
      toast.success(`Entrou no grupo «${chat!.name ?? 'Grupo'}».`)
      router.push(`/mensagens/${groupId}`)
    } catch (e) {
      toast.error((e as Error).message || 'Não foi possível aderir ao grupo.')
    } finally {
      setBusy(false)
    }
  }

  const button = isMember ? (
    <button
      type="button"
      onClick={() => router.push(`/mensagens/${groupId}`)}
      className={cn(
        'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition active:scale-95',
        variant === 'mine'
          ? 'bg-primary-foreground text-primary hover:bg-primary-foreground/90'
          : 'bg-foreground text-background hover:bg-foreground/90',
      )}
    >
      <Check className="size-4" aria-hidden /> Abrir grupo
    </button>
  ) : (
    <button
      type="button"
      onClick={join}
      disabled={busy}
      className={cn(
        'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-5 text-[13px] font-bold transition active:scale-95 disabled:opacity-60',
        variant === 'mine'
          ? 'bg-primary-foreground text-primary hover:bg-primary-foreground/90'
          : 'bg-primary text-primary-foreground hover:bg-primary/90',
      )}
    >
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
      Aderir
    </button>
  )

  // Inside a chat bubble there is little horizontal room, so the button sits below.
  const stacked = full || variant !== 'card'

  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-2 rounded-2xl border text-left',
        full ? 'p-4 sm:p-5' : 'p-2.5',
        stacked && !full && 'w-full min-w-[200px]',
        tone,
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <GroupAvatar chat={chat} size={full ? 64 : 42} className={variant === 'mine' ? 'bg-primary-foreground/20 text-primary-foreground' : undefined} />
        <div className="min-w-0 flex-1">
          <p className={cn('truncate font-display font-bold leading-tight', full ? 'text-lg' : 'text-sm')}>{chat.name ?? 'Grupo'}</p>
          <p className={cn('mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px]', variant === 'mine' ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
            <span>{memberCount === 1 ? '1 membro' : `${memberCount} membros`}</span>
            {admin?.username && (
              <>
                <span aria-hidden>·</span>
                <span className="truncate">Admin @{admin.username}</span>
              </>
            )}
          </p>
        </div>
        {!stacked && button}
      </div>

      {chat.description && (
        <p
          className={cn(
            'break-words text-[12.5px] leading-relaxed',
            full ? '' : 'line-clamp-2',
            variant === 'mine' ? 'text-primary-foreground/90' : 'text-muted-foreground',
          )}
        >
          {chat.description}
        </p>
      )}

      {stacked && <div className={cn('flex', full ? 'flex-col gap-2' : 'justify-end')}>{button}</div>}

      {full && (
        <p className={cn('text-center text-[11px] leading-relaxed', variant === 'mine' ? 'text-primary-foreground/75' : 'text-muted-foreground')}>
          {isMember
            ? 'Já faz parte deste grupo.'
            : canJoin
              ? 'Ao aderir, entra imediatamente e recebe as mensagens do grupo.'
              : 'Entre na sua conta WorldChat para aderir a este grupo.'}
        </p>
      )}
    </div>
  )
}
