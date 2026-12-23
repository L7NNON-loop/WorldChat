'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { AtSign, Bell, CheckCheck, Heart, MessageCircle, MessageSquare, Reply, ShieldCheck, Trash2, UserPlus } from 'lucide-react'
import { clearNotifications, markNotificationsRead } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { timeAgo } from '@/lib/constants'
import { useNotifications, useUser } from '@/lib/hooks'
import type { AppNotification, NotificationType } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from './avatar'
import { EmptyState, Processing } from './modal'
import { NotificationToggle } from './notifications-toggle'

const TYPE_META: Record<NotificationType, { icon: typeof Heart; label: string; tone: string }> = {
  message: { icon: MessageCircle, label: 'Enviou-te uma mensagem', tone: 'bg-primary text-primary-foreground' },
  mention: { icon: AtSign, label: 'Mencionou-te', tone: 'bg-primary text-primary-foreground' },
  comment: { icon: MessageSquare, label: 'Comentou na tua publicação', tone: 'bg-accent text-accent-foreground' },
  comment_reply: { icon: Reply, label: 'Respondeu ao teu comentário', tone: 'bg-foreground text-background' },
  comment_like: { icon: Heart, label: 'Gostou do teu comentário', tone: 'bg-destructive text-primary-foreground' },
  follow: { icon: UserPlus, label: 'Começou a seguir-te', tone: 'bg-primary text-primary-foreground' },
  system: { icon: ShieldCheck, label: 'Mensagem da equipa', tone: 'bg-primary text-primary-foreground' },
}

function describe(n: AppNotification) {
  if (n.type === 'message') return n.chatName ? `enviou uma mensagem no grupo “${n.chatName}”` : 'enviou-te uma mensagem'
  if (n.type === 'system') return 'enviou uma resposta da análise de conta'
  if (n.type === 'mention') return n.commentId ? 'mencionou-te num comentário' : 'mencionou-te numa publicação'
  if (n.type === 'comment') return 'comentou na tua publicação'
  if (n.type === 'comment_reply') return 'respondeu ao teu comentário'
  if (n.type === 'follow') return 'começou a seguir-te'
  return 'gostou do teu comentário'
}

function NotificationRow({ item, highlighted }: { item: AppNotification; highlighted: boolean }) {
  const { user: actor } = useUser(item.actorUid)
  const meta = TYPE_META[item.type] ?? TYPE_META.mention
  const Icon = meta.icon
  const href =
    item.type === 'message'
      ? item.chatId
        ? `/mensagens/${item.chatId}`
        : '/mensagens'
      : item.type === 'system'
        ? '/verificado'
        : item.postId
          ? `/p/${item.postId}#comentarios`
          : actor?.username
            ? `/u/${actor.username}`
            : '/'
  const date = new Date(item.createdAt).toLocaleString('pt-PT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

  return (
    <li>
      <Link
        href={href}
        className={cn(
          'flex items-start gap-3 px-4 py-3 transition hover:bg-muted/60',
          (highlighted || !item.read) && 'bg-primary/[0.04]',
        )}
      >
        <span className="relative shrink-0">
          <Avatar user={actor} size={40} />
          <span className={cn('absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full border-2 border-card', meta.tone)}>
            <Icon className="size-2.5" aria-hidden />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] leading-snug">
            <UserName user={actor} className="inline-flex align-baseline" /> {describe(item)}
          </p>
          {item.text && (
            <p
              className={cn(
                'mt-0.5 break-words text-xs leading-relaxed text-muted-foreground',
                item.type === 'system' ? 'line-clamp-3 rounded-xl bg-muted/60 px-2.5 py-1.5' : 'line-clamp-2',
              )}
            >
              {item.type === 'system' ? item.text : `“${item.text}”`}
            </p>
          )}
          <p className="mt-0.5 text-[11px] text-muted-foreground" title={date}>
            {timeAgo(item.createdAt)}
          </p>
        </div>
        {(highlighted || !item.read) && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Não lida" />}
      </Link>
    </li>
  )
}

export function NotificationsView() {
  const { user } = useAuth()
  const { notifications, unread, loading } = useNotifications(user?.uid)
  const [highlighted, setHighlighted] = useState<Set<string>>(new Set())
  const markedRef = useRef(false)
  const unreadKey = notifications
    .filter((n) => !n.read)
    .map((n) => n.id)
    .join(',')

  useEffect(() => {
    if (!unreadKey) return
    const ids = unreadKey.split(',')
    setHighlighted((prev) => {
      const next = new Set(prev)
      let changed = false
      for (const id of ids) {
        if (!next.has(id)) {
          next.add(id)
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [unreadKey])

  useEffect(() => {
    if (!user || !unreadKey || markedRef.current) return
    markedRef.current = true
    const ids = unreadKey.split(',')
    const t = setTimeout(() => {
      markNotificationsRead(user.uid, ids).catch(() => {})
    }, 900)
    return () => clearTimeout(t)
  }, [unreadKey, user])

  const { today, earlier } = useMemo(() => {
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)
    const threshold = startOfDay.getTime()
    return {
      today: notifications.filter((n) => n.createdAt >= threshold),
      earlier: notifications.filter((n) => n.createdAt < threshold),
    }
  }, [notifications])

  async function markAll() {
    if (!user) return
    const ids = notifications.filter((n) => !n.read).map((n) => n.id)
    if (!ids.length) return
    try {
      await markNotificationsRead(user.uid, ids)
      toast.success('Notificações marcadas como lidas.')
    } catch {
      toast.error('Não foi possível atualizar.')
    }
  }

  async function clearAll() {
    if (!user) return
    if (!notifications.length) return
    try {
      await clearNotifications(user.uid)
      setHighlighted(new Set())
      toast.success('Notificações limpas.')
    } catch {
      toast.error('Não foi possível limpar.')
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-5">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold">Notificações</h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
            {unread > 0 ? (
              <>
                <span className="size-1.5 rounded-full bg-primary" />
                {unread} {unread === 1 ? 'não lida' : 'não lidas'}
              </>
            ) : (
              'Está tudo em dia'
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={markAll}
            disabled={unread === 0}
            className="flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition hover:bg-muted disabled:opacity-40"
          >
            <CheckCheck className="size-4" /> Lidas
          </button>
          <button
            type="button"
            onClick={clearAll}
            disabled={notifications.length === 0}
            className="flex size-9 items-center justify-center rounded-full border text-muted-foreground transition hover:bg-muted hover:text-destructive disabled:opacity-40"
            aria-label="Limpar notificações"
            title="Limpar notificações"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>

      <div className="px-4 pb-3">
        <NotificationToggle />
      </div>

      {loading ? (
        <Processing label="A carregar notificações..." />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={<Bell className="size-8" strokeWidth={1.5} />}
          title="Sem notificações"
          text="Ative as notificações acima para receber avisos de mensagens, publicações e interações, mesmo com a app fechada. Seguidores, menções, respostas, gostos e mensagens recebidas também aparecem aqui."
        />
      ) : (
        <div className="pb-6">
          {today.length > 0 && (
            <section aria-label="Hoje">
              <h2 className="px-4 pb-1 pt-2 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Hoje</h2>
              <ul className="divide-y divide-border/60 border-y">
                {today.map((n) => (
                  <NotificationRow key={n.id} item={n} highlighted={highlighted.has(n.id)} />
                ))}
              </ul>
            </section>
          )}
          {earlier.length > 0 && (
            <section aria-label="Anteriores" className="mt-4">
              <h2 className="px-4 pb-1 pt-2 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Anteriores</h2>
              <ul className="divide-y divide-border/60 border-y">
                {earlier.map((n) => (
                  <NotificationRow key={n.id} item={n} highlighted={highlighted.has(n.id)} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
