'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useAuth } from '@/lib/auth-context'
import { alertsActive, alertsPrefOn, showSystemNotification } from '@/lib/browser-notifications'
import { supabaseConfigured } from '@/lib/config'
import { notificationFromRow, postFromRow, storyFromRow, type Row } from '@/lib/db/mappers'
import { hasPushSubscription } from '@/lib/push-client'
import { getSupabase } from '@/lib/supabase/client'
import type { AppNotification, Post, Story } from '@/lib/types'

type Actor = { username: string; avatar: string }

type AlertInput = {
  title: string
  body: string
  url: string
  tag: string
  action: string
  icon?: string
}

function postBody(post: Post) {
  const caption = post.caption?.trim()
  if (caption) return caption.slice(0, 140)
  if (post.type === 'balance') return 'Publicou o saldo da carteira.'
  if (post.type === 'stats') return 'Publicou as suas estatísticas.'
  if (post.type === 'video') return 'Novo vídeo publicado.'
  if (post.type === 'text') return 'Nova publicação de texto.'
  return 'Nova foto publicada.'
}

/**
 * Watches for new notifications, stories and publications while signed in. With the app
 * visible it raises an in-app toast; when the app is hidden the server-side Web Push
 * subscription (if available) alerts the device instead.
 */
export function NotificationWatcher() {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const router = useRouter()
  const pathname = usePathname()
  const pathRef = useRef(pathname)
  const routerRef = useRef(router)

  useEffect(() => {
    pathRef.current = pathname
  }, [pathname])

  useEffect(() => {
    routerRef.current = router
  }, [router])

  useEffect(() => {
    if (!uid || !supabaseConfigured) return
    const supabase = getSupabase()
    const actors = new Map<string, Actor>()
    const pendingAlerts: AlertInput[] = []

    const showToast = (input: AlertInput) => {
      toast.message(input.title, {
        id: input.tag,
        description: input.body,
        duration: 6000,
        action: { label: input.action, onClick: () => routerRef.current.push(input.url) },
      })
    }

    const flushPending = () => {
      if (document.visibilityState === 'hidden' || !alertsPrefOn()) return
      while (pendingAlerts.length) {
        const next = pendingAlerts.shift()
        if (next) showToast(next)
      }
    }

    const actorFor = async (id: string): Promise<Actor> => {
      const cached = actors.get(id)
      if (cached) return cached
      try {
        const { data } = await supabase.from('profiles').select('username, avatar').eq('id', id).maybeSingle()
        const row = (data ?? null) as Row | null
        const actor: Actor = {
          username: row?.username?.trim() || '',
          avatar: row?.avatar?.trim() || '',
        }
        actors.set(id, actor)
        return actor
      } catch {
        return { username: '', avatar: '' }
      }
    }

    const deliver = async (input: AlertInput) => {
      if (typeof document === 'undefined') return
      if (document.visibilityState === 'hidden') {
        // Server Web Push can reach this device only when a subscription really exists;
        // otherwise keep the alert local so nothing is silently dropped in the background.
        if (await hasPushSubscription(uid)) return
        if (alertsActive()) {
          await showSystemNotification(input)
          return
        }
        if (alertsPrefOn()) {
          pendingAlerts.push(input)
          if (pendingAlerts.length > 5) pendingAlerts.shift()
        }
        return
      }
      if (!alertsPrefOn()) return
      showToast(input)
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') flushPending()
    }
    document.addEventListener('visibilitychange', onVisibility)

    const handleStory = (row: Row) => {
      const story = storyFromRow(row) as Story
      if (!story.uid || story.uid === uid || story.expiresAt <= Date.now()) return
      void (async () => {
        const actor = await actorFor(story.uid)
        const caption = story.caption?.trim()
        await deliver({
          title: `Nova história de @${actor.username || 'alguém'}`,
          body: caption ? caption.slice(0, 120) : 'Toque para ver antes de desaparecer.',
          url: '/',
          tag: `story-${story.id}`,
          action: 'Ver',
          icon: actor.avatar || undefined,
        })
      })()
    }

    const handlePost = (row: Row) => {
      const post = postFromRow(row) as Post
      if (!post.uid || post.uid === uid || Date.now() - post.createdAt > 60_000) return
      void (async () => {
        const { data: following } = await supabase
          .from('follows')
          .select('follower')
          .eq('follower', uid)
          .eq('following', post.uid)
          .maybeSingle()
        if (!following) return
        const actor = await actorFor(post.uid)
        await deliver({
          title: `Nova publicação de @${actor.username || 'alguém'}`,
          body: postBody(post),
          url: `/p/${post.id}`,
          tag: `post-${post.id}`,
          action: 'Ver',
          icon: actor.avatar || undefined,
        })
      })()
    }

    const handleNotification = (row: Row) => {
      const item = notificationFromRow(row) as AppNotification
      if (!item || item.read || !item.actorUid || item.actorUid === uid) return
      const notificationId = item.id
      void (async () => {
        const actor = await actorFor(item.actorUid)
        const handle = actor.username ? `@${actor.username}` : 'Alguém'
        const text = item.text?.trim() || ''

        if (item.type === 'message') {
          const chatId = item.chatId
          if (!chatId || pathRef.current === `/mensagens/${chatId}`) return
          const preview = text || 'Nova mensagem'
          const group = Boolean(item.chatName)
          await deliver({
            title: group ? `Nova mensagem em ${item.chatName}` : `Nova mensagem de ${handle}`,
            body: (group ? `${handle}: ${preview}` : preview).slice(0, 140),
            url: `/mensagens/${chatId}`,
            tag: `chat-${chatId}`,
            action: 'Abrir',
            icon: actor.avatar || undefined,
          })
          return
        }

        if (item.type === 'follow') {
          await deliver({
            title: `${handle} começou a seguir-te`,
            body: 'Toque para ver o perfil.',
            url: actor.username ? `/u/${actor.username}` : '/notificacoes',
            tag: `follow-${item.actorUid}`,
            action: 'Ver',
            icon: actor.avatar || undefined,
          })
          return
        }

        if (item.type === 'system') {
          await deliver({
            title: 'WorldChat',
            body: text || 'Tem uma nova mensagem da equipa.',
            url: '/verificado',
            tag: `system-${notificationId}`,
            action: 'Ver',
          })
          return
        }

        const titles: Record<string, string> = {
          comment: `${handle} comentou na tua publicação`,
          comment_reply: `${handle} respondeu ao teu comentário`,
          mention: `${handle} mencionou-te`,
          comment_like: `${handle} gostou do teu comentário`,
        }
        await deliver({
          title: titles[item.type] ?? `${handle} interagiu contigo`,
          body: text ? `“${text}”` : 'Toque para ver.',
          url: item.postId ? `/p/${item.postId}#comentarios` : '/notificacoes',
          tag: `post-${item.postId ?? item.commentId ?? item.actorUid}`,
          action: 'Ver',
          icon: actor.avatar || undefined,
        })
      })()
    }

    const channel = supabase
      .channel(`wc-watcher-${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stories' }, (payload) => handleStory(payload.new as Row))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, (payload) => handlePost(payload.new as Row))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` },
        (payload) => handleNotification(payload.new as Row),
      )
      .subscribe()

    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      void supabase.removeChannel(channel)
    }
  }, [uid])

  return null
}
