'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { ExternalLink, X } from 'lucide-react'
import { useBackToClose } from '@/lib/back'
import type { UserProfile } from '@/lib/types'
import { Avatar } from '../avatar'

/** Full-screen viewer opened when someone taps a photo in a conversation. */
export function ChatImageViewer({
  url,
  alt,
  author,
  caption,
  mine,
  timeLabel,
  onClose,
}: {
  url: string
  alt: string
  author?: UserProfile | null
  caption?: string
  mine: boolean
  timeLabel?: string
  onClose: () => void
}) {
  useBackToClose(true, onClose)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [onClose])

  if (typeof document === 'undefined') return null

  const sender = author?.username ? `@${author.username}` : mine ? 'Você' : 'Imagem'

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-black text-white"
      role="dialog"
      aria-modal="true"
      aria-label={`Imagem enviada por ${sender}`}
    >
      <header className="flex items-center gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {author ? (
          <Avatar user={author} size={34} />
        ) : (
          <span className="size-[34px] rounded-full bg-white/15" aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{sender}</p>
          {timeLabel && <p className="text-[11px] text-white/60">{timeLabel}</p>}
        </div>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex size-10 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"
          aria-label="Abrir imagem em tamanho original"
        >
          <ExternalLink className="size-[18px]" aria-hidden />
        </a>
        <button
          type="button"
          onClick={onClose}
          className="flex size-10 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"
          aria-label="Fechar imagem"
        >
          <X className="size-5" aria-hidden />
        </button>
      </header>

      <div
        onClick={onClose}
        className="flex min-h-0 flex-1 cursor-zoom-out items-center justify-center p-2 sm:p-6"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={alt}
          className="max-h-full max-w-full cursor-default select-none object-contain"
          draggable={false}
          onClick={(event) => event.stopPropagation()}
        />
      </div>

      {caption && (
        <p className="whitespace-pre-wrap break-words px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-sm leading-relaxed text-white/85">
          {caption}
        </p>
      )}
    </div>,
    document.body,
  )
}
