'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ImagePlay, X } from 'lucide-react'
import { addComment } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { QUICK_EMOJIS, QUICK_EMOJI_CHARS, appleEmojiUrl } from '@/lib/constants'
import type { Comment, UserProfile } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar } from './avatar'
import { GifPicker } from './gif-picker'

export type CommentReplyTarget = { comment: Comment; author: UserProfile | null } | null

/** Comment input with quick emojis and the bundled GIF library. */
export function CommentComposer({
  postId,
  replyTo,
  onCancelReply,
  compact,
}: {
  postId: string
  replyTo: CommentReplyTarget
  onCancelReply: () => void
  compact?: boolean
}) {
  const { user, profile } = useAuth()
  const [text, setText] = useState('')
  const [gif, setGif] = useState<string | null>(null)
  const [gifsOpen, setGifsOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = `comment-${postId}${compact ? '-sheet' : '-detail'}`

  useEffect(() => {
    if (replyTo) inputRef.current?.focus()
  }, [replyTo])

  const canSend = Boolean(text.trim() || gif) && !sending

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!user || !canSend) return
    setSending(true)
    try {
      await addComment(postId, user.uid, text, {
        ...(replyTo ? { replyTo: replyTo.comment.id } : {}),
        ...(gif ? { gif } : {}),
      })
      setText('')
      setGif(null)
      setGifsOpen(false)
      onCancelReply()
    } catch {
      toast.error('Sem ligação. Tente novamente.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="no-select">
      <div className="mb-2 flex items-center gap-1">
        <div className="no-scrollbar flex min-w-0 flex-1 gap-0.5 overflow-x-auto">
          {QUICK_EMOJIS.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setText((t) => t + QUICK_EMOJI_CHARS[code])}
              className="shrink-0 rounded-full p-1 transition hover:scale-110"
              aria-label="Inserir emoji"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={appleEmojiUrl(code)} alt="" draggable={false} className="size-6" />
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setGifsOpen((o) => !o)}
          aria-expanded={gifsOpen}
          className={cn(
            'flex h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold transition active:scale-95',
            gifsOpen
              ? 'border-foreground bg-foreground text-background'
              : 'border-border bg-background text-foreground hover:bg-muted',
          )}
        >
          <ImagePlay className="size-3.5" aria-hidden /> GIF
        </button>
      </div>

      {gifsOpen && (
        <GifPicker
          className="mb-2"
          onPick={(src) => {
            setGif(src)
            setGifsOpen(false)
            inputRef.current?.focus()
          }}
        />
      )}

      {gif && (
        <div className="mb-2 flex items-center gap-2 rounded-2xl border bg-muted/40 p-1.5 pr-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={gif} alt="GIF selecionado" draggable={false} className="size-12 shrink-0 rounded-xl object-cover" />
          <span className="min-w-0 flex-1 truncate text-xs font-medium">GIF pronto a enviar</span>
          <button
            type="button"
            onClick={() => setGif(null)}
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-background hover:text-foreground"
            aria-label="Remover GIF"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {replyTo && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-1.5 text-[11px] text-muted-foreground">
          <span className="truncate">
            A responder a <span className="font-semibold text-foreground">@{replyTo.author?.username ?? 'utilizador'}</span>
          </span>
          <button
            type="button"
            onClick={onCancelReply}
            className="rounded-full p-0.5 hover:bg-background"
            aria-label="Cancelar resposta"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <form onSubmit={submit} className="flex items-center gap-2">
        <Avatar user={profile} size={32} />
        <label className="sr-only" htmlFor={inputId}>
          Comentário
        </label>
        <input
          ref={inputRef}
          id={inputId}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
          }}
          placeholder={
            replyTo ? `Responder a @${replyTo.author?.username ?? ''}...` : `Comentar como ${profile?.username ?? ''}...`
          }
          className="h-10 min-w-0 flex-1 rounded-full border bg-muted/50 px-3.5 text-sm outline-none focus:border-foreground focus:bg-background"
          maxLength={500}
        />
        <button
          type="submit"
          disabled={!canSend}
          className="h-10 shrink-0 rounded-full bg-foreground px-3.5 text-xs font-semibold text-background transition hover:bg-foreground/90 disabled:opacity-40"
        >
          {gif && !text.trim() ? 'Enviar' : 'Publicar'}
        </button>
      </form>
    </div>
  )
}
