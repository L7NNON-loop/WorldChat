'use client'

import { useRef, useState, type MouseEvent as ReactMouseEvent, type TouchEvent as ReactTouchEvent } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Copy, ExternalLink, Link2, MessageCircle, Share2 } from 'lucide-react'
import { openDM, sendMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { postKind } from '@/lib/constants'
import type { Post } from '@/lib/types'
import { Modal } from './modal'

/**
 * Press-and-hold / right-click detection for surfaces where the browser's native
 * menu (save image, open in new tab, text selection) should be replaced by
 * WorldChat's own actions.
 */
export function usePressMenu(onOpen: () => void, delay = 420) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const origin = useRef<{ x: number; y: number } | null>(null)
  const openedAt = useRef(0)

  function clear() {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    origin.current = null
  }

  function openNow() {
    clear()
    openedAt.current = Date.now()
    onOpen()
  }

  return {
    onTouchStart: (e: ReactTouchEvent) => {
      if (e.touches.length !== 1) return clear()
      const t = e.touches[0]
      origin.current = { x: t.clientX, y: t.clientY }
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(openNow, delay)
    },
    onTouchMove: (e: ReactTouchEvent) => {
      const t = e.touches[0]
      const start = origin.current
      if (!start || !t) return
      if (Math.abs(t.clientX - start.x) > 10 || Math.abs(t.clientY - start.y) > 10) clear()
    },
    onTouchEnd: clear,
    onTouchCancel: clear,
    onContextMenu: (e: ReactMouseEvent) => {
      e.preventDefault()
      // Android also fires contextmenu for the same gesture right after the timer opened the sheet.
      if (Date.now() - openedAt.current < 700) return
      openNow()
    },
  }
}

export type PostActionMode = 'image' | 'caption'

async function sharePost(post: Post, username?: string) {
  const url = `${window.location.origin}/p/${post.id}`
  const caption = post.caption?.trim() ?? ''
  const payload = {
    title: username ? `Publicação de @${username} na WorldChat` : 'Publicação na WorldChat',
    text: caption ? caption.slice(0, 140) : 'Vê esta publicação na WorldChat.',
    url,
  }
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(payload)
      return true
    } catch (err) {
      if ((err as Error).name === 'AbortError') return false
    }
  }
  try {
    await navigator.clipboard?.writeText(url)
    toast.success('Link copiado para partilhar!')
  } catch {
    toast.error('Não foi possível copiar o link.')
  }
  return true
}

/** Bottom sheet with the actions available when pressing a post image or its caption. */
export function PostActionsSheet({
  post,
  authorUsername,
  authorName,
  mode,
  open,
  onClose,
}: {
  post: Post
  authorUsername?: string
  authorName?: string
  mode: PostActionMode
  open: boolean
  onClose: () => void
}) {
  const { user } = useAuth()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const caption = post.caption?.trim() ?? ''
  const mine = Boolean(user && user.uid === post.uid)
  const who = authorUsername ? `@${authorUsername}` : 'autor'

  async function share() {
    const done = await sharePost(post, authorUsername)
    if (done) onClose()
  }

  async function copyLink() {
    try {
      await navigator.clipboard?.writeText(`${window.location.origin}/p/${post.id}`)
      toast.success('Link da publicação copiado!')
      onClose()
    } catch {
      toast.error('Não foi possível copiar o link.')
    }
  }

  async function copyCaption() {
    try {
      await navigator.clipboard?.writeText(caption)
      toast.success('Texto copiado!')
      onClose()
    } catch {
      toast.error('Não foi possível copiar o texto.')
    }
  }

  async function replyPrivately() {
    if (!user || mine || busy) return
    setBusy(true)
    try {
      const chatId = await openDM(user.uid, post.uid)
      const excerpt = caption ? caption.slice(0, 140) : 'Publicação'
      await sendMessage(
        chatId,
        user.uid,
        {
          kind: post.mediaUrl ? 'image' : 'text',
          ...(post.mediaUrl ? { mediaUrl: post.mediaUrl, fileName: 'Publicação' } : {}),
          text: caption ? caption.slice(0, 300) : 'Em resposta à tua publicação',
          replyTo: {
            id: post.id,
            uid: post.uid,
            kind: postKind(post) === 'video' ? 'image' : 'text',
            text: excerpt,
          },
        },
        [post.uid],
      )
      onClose()
      router.push(`/mensagens/${chatId}`)
    } catch (err) {
      toast.error((err as Error)?.message || 'Sem ligação. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'image' ? `Imagem de ${who}` : 'Descrição da publicação'}
      className="sm:max-w-sm"
    >
      <div className="flex flex-col gap-1 p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {mode === 'image' && post.mediaUrl && (
          <div className="mb-1.5 flex items-center gap-3 rounded-2xl bg-muted/60 p-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.mediaUrl}
              alt=""
              draggable={false}
              className="size-14 shrink-0 rounded-xl object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{authorName || who}</p>
              <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                {caption || 'Sem descrição'}
              </p>
            </div>
          </div>
        )}

        {mode === 'caption' && caption && (
          <p className="mb-1.5 whitespace-pre-line break-words rounded-2xl bg-muted/60 px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground/90">
            {caption}
          </p>
        )}

        {mode === 'caption' && caption && (
          <ActionRow icon={<Copy className="size-[18px]" />} label="Copiar texto" hint="Copia a descrição" onClick={copyCaption} />
        )}
        <ActionRow
          icon={<Share2 className="size-[18px]" />}
          label="Partilhar publicação"
          hint="Enviar pelo sistema ou copiar link"
          onClick={share}
        />
        {mode === 'image' && !mine && (
          <ActionRow
            icon={<MessageCircle className="size-[18px]" />}
            label="Responder no privado"
            hint={`Enviar imagem a ${who} por mensagem`}
            onClick={replyPrivately}
            disabled={busy}
          />
        )}
        <ActionRow
          icon={<Link2 className="size-[18px]" />}
          label="Copiar link"
          hint={`/p/${post.id}`}
          onClick={copyLink}
        />
        <ActionRow
          icon={<ExternalLink className="size-[18px]" />}
          label="Abrir publicação"
          onClick={() => {
            onClose()
            router.push(`/p/${post.id}`)
          }}
        />
      </div>
    </Modal>
  )
}

function ActionRow({
  icon,
  label,
  hint,
  onClick,
  disabled,
}: {
  icon: React.ReactNode
  label: string
  hint?: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition hover:bg-muted active:scale-[0.99] disabled:opacity-50"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-tight">{label}</span>
        {hint && <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{hint}</span>}
      </span>
    </button>
  )
}
