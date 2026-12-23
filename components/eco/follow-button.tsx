'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Check, Clock, UserCheck, UserPlus } from 'lucide-react'
import {
  acceptFriendRequest,
  cancelFriendRequest,
  removeFriend,
  sendFriendRequest,
  toggleFollow,
} from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { accountTypeOf } from '@/lib/constants'
import { useRtdb } from '@/lib/hooks'
import type { FriendRequest, UserProfile } from '@/lib/types'
import { cn } from '@/lib/utils'

export type RelationshipState = 'none' | 'following' | 'friend' | 'incoming' | 'outgoing'

/** Single source of truth for follow (professional) and friend request (personal) actions. */
export function useRelationship(target?: UserProfile | null) {
  const { user } = useAuth()
  const me = user?.uid
  const type = accountTypeOf(target)
  const isSelf = Boolean(me && target && me === target.uid)
  const { data: following } = useRtdb<number>(me && target ? `following/${me}/${target.uid}` : null)
  const { data: friend } = useRtdb<number>(me && target ? `friends/${me}/${target.uid}` : null)
  const { data: incoming } = useRtdb<FriendRequest>(me && target ? `friendRequests/${me}/${target.uid}` : null)
  const { data: outgoing } = useRtdb<FriendRequest>(me && target ? `friendRequests/${target.uid}/${me}` : null)
  const [busy, setBusy] = useState(false)

  const state: RelationshipState =
    type === 'professional'
      ? following
        ? 'following'
        : 'none'
      : friend
        ? 'friend'
        : incoming
          ? 'incoming'
          : outgoing
            ? 'outgoing'
            : 'none'

  async function toggle() {
    if (!me || !target || isSelf || busy) return
    setBusy(true)
    try {
      if (type === 'professional') {
        await toggleFollow(me, target.uid, Boolean(following))
        toast.success(following ? `Deixaste de seguir @${target.username}.` : `Começaste a seguir @${target.username}.`)
      } else if (friend) {
        await removeFriend(me, target.uid)
        toast(`Removeste @${target.username} dos amigos.`)
      } else if (incoming) {
        await acceptFriendRequest(me, target.uid)
        toast.success(`Agora é amigo de @${target.username}.`)
      } else if (outgoing) {
        await cancelFriendRequest(me, target.uid)
        toast('Pedido de amizade cancelado.')
      } else {
        await sendFriendRequest(me, target.uid)
        toast.success(`Pedido de amizade enviado a @${target.username}.`)
      }
    } catch {
      toast.error('Sem ligação. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return { state, toggle, busy, type, isSelf }
}

/** Slim inline pill shown beside an author's name on posts and comments. */
export function FollowPill({ target, className }: { target?: UserProfile | null; className?: string }) {
  const { state, toggle, busy, type, isSelf } = useRelationship(target)
  if (!target || isSelf) return null

  const base =
    'inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 text-[10px] font-bold leading-none transition active:scale-95 disabled:opacity-60'

  if (type === 'professional') {
    return state === 'following' ? (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          toggle()
        }}
        disabled={busy}
        className={cn(base, 'border-border bg-muted text-muted-foreground hover:bg-muted/70', className)}
        aria-label={`Deixar de seguir ${target.username}`}
      >
        <Check className="size-3" /> A seguir
      </button>
    ) : (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          toggle()
        }}
        disabled={busy}
        className={cn(base, 'border-primary/30 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground', className)}
        aria-label={`Seguir ${target.username}`}
      >
        <UserPlus className="size-3" /> Seguir
      </button>
    )
  }

  if (state === 'friend') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          toggle()
        }}
        disabled={busy}
        className={cn(base, 'border-border bg-muted text-muted-foreground hover:bg-muted/70', className)}
        aria-label={`Remover amizade com ${target.username}`}
      >
        <UserCheck className="size-3" /> Amigos
      </button>
    )
  }
  if (state === 'outgoing') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          toggle()
        }}
        disabled={busy}
        className={cn(base, 'border-border bg-muted text-muted-foreground hover:bg-muted/70', className)}
        aria-label="Cancelar pedido de amizade"
      >
        <Clock className="size-3" /> Pedido enviado
      </button>
    )
  }
  if (state === 'incoming') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          toggle()
        }}
        disabled={busy}
        className={cn(base, 'border-primary bg-primary text-primary-foreground hover:bg-primary/90', className)}
        aria-label={`Aceitar pedido de amizade de ${target.username}`}
      >
        <Check className="size-3" /> Aceitar pedido
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        toggle()
      }}
      disabled={busy}
      className={cn(base, 'border-primary/30 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground', className)}
      aria-label={`Adicionar ${target.username} como amigo`}
    >
      <UserPlus className="size-3" /> Adicionar
    </button>
  )
}
