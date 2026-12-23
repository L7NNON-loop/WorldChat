'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import useEmblaCarousel from 'embla-carousel-react'
import { Bookmark, ChevronLeft, ChevronRight, Heart, Share2, X } from 'lucide-react'
import { toast } from 'sonner'
import { togglePhotoLike, togglePhotoSave } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useBackToClose } from '@/lib/back'
import { formatCount, formatDate } from '@/lib/constants'
import { useRtdb } from '@/lib/hooks'
import type { ProfilePhoto, UserProfile } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from './avatar'

export type ViewerKind = 'avatar' | 'cover'

/** Full-screen, swipeable gallery of a profile's photos (newest first). */
export function PhotoViewer({
  user,
  photos,
  kind,
  onClose,
}: {
  user: UserProfile
  photos: ProfilePhoto[]
  kind: ViewerKind
  onClose: () => void
}) {
  const [emblaRef, embla] = useEmblaCarousel({ containScroll: 'trimSnaps' })
  const [index, setIndex] = useState(0)

  useBackToClose(true, onClose)

  useEffect(() => {
    if (!embla) return
    const onSelect = () => setIndex(embla.selectedScrollSnap())
    onSelect()
    embla.on('select', onSelect)
    return () => {
      embla.off('select', onSelect)
    }
  }, [embla])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') embla?.scrollPrev()
      if (e.key === 'ArrowRight') embla?.scrollNext()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [embla, onClose])

  if (typeof document === 'undefined' || photos.length === 0) return null
  const photo = photos[index] ?? photos[0]
  const label = kind === 'avatar' ? 'Foto de perfil' : 'Foto de capa'

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-foreground text-background"
      role="dialog"
      aria-modal="true"
      aria-label={`${label} de ${user.username}`}
    >
      <header className="relative z-10 flex items-center gap-3 px-4 py-3">
        <Avatar user={user} size={36} />
        <div className="min-w-0 flex-1">
          <UserName user={user} className="text-sm" />
          <p className="truncate text-[11px] text-background/70">
            {label} · {index === 0 ? 'Atual' : 'Anterior'} · {formatDate(photo.createdAt)}
          </p>
        </div>
        {photos.length > 1 && (
          <span className="rounded-full bg-background/15 px-2.5 py-1 text-[11px] font-semibold">
            {index + 1} / {photos.length}
          </span>
        )}
        <button
          onClick={onClose}
          className="rounded-full p-2 transition hover:bg-background/15"
          aria-label="Fechar"
        >
          <X className="size-5" />
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        <div className="h-full overflow-hidden" ref={emblaRef}>
          <div className="flex h-full touch-pan-y">
            {photos.map((p) => (
              <div key={p.id} className="flex h-full min-w-0 flex-[0_0_100%] items-center justify-center px-4 sm:px-14">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.url}
                  alt={`${label} de ${user.username} — ${formatDate(p.createdAt)}`}
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className={cn(
                    'max-h-full w-auto max-w-full select-none object-contain shadow-2xl',
                    kind === 'avatar' ? 'rounded-3xl' : 'rounded-2xl',
                  )}
                />
              </div>
            ))}
          </div>
        </div>
        {photos.length > 1 && (
          <>
            <button
              onClick={() => embla?.scrollPrev()}
              disabled={index === 0}
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-background/15 p-2 backdrop-blur transition hover:bg-background/25 disabled:opacity-20 sm:left-4"
              aria-label="Foto anterior"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              onClick={() => embla?.scrollNext()}
              disabled={index === photos.length - 1}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-background/15 p-2 backdrop-blur transition hover:bg-background/25 disabled:opacity-20 sm:right-4"
              aria-label="Próxima foto"
            >
              <ChevronRight className="size-5" />
            </button>
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
              {photos.slice(0, 8).map((p, i) => (
                <span
                  key={p.id}
                  className={cn('h-1.5 rounded-full transition-all', i === index ? 'w-5 bg-background' : 'w-1.5 bg-background/40')}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {photos.length > 1 && (
        <p className="pt-2 text-center text-[11px] text-background/60">
          Deslize para o lado para ver as fotos anteriores
        </p>
      )}
      <PhotoActions photo={photo} username={user.username} />
    </div>,
    document.body,
  )
}

function PhotoActions({ photo, username }: { photo: ProfilePhoto; username: string }) {
  const { user } = useAuth()
  const uid = user?.uid
  const { data: likes } = useRtdb<Record<string, number>>(`photoLikes/${photo.id}`)
  const { data: saved } = useRtdb<number>(uid ? `photoSaves/${uid}/${photo.id}` : null)
  const liked = Boolean(uid && likes?.[uid])
  const count = likes ? Object.keys(likes).length : 0
  const isSaved = Boolean(saved)

  return (
    <footer className="flex items-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 sm:gap-3">
      <button
        onClick={() => uid && togglePhotoLike(uid, photo.id, liked).catch(() => toast.error('Sem ligação.'))}
        aria-pressed={liked}
        aria-label={liked ? 'Remover gosto da foto' : 'Dar gosto à foto'}
        className="flex items-center gap-1.5 rounded-full bg-background/15 px-4 py-2.5 text-sm font-semibold transition hover:bg-background/25"
      >
        <Heart className={cn('size-5 transition', liked && 'animate-reaction-in fill-destructive text-destructive')} />
        {count > 0 ? formatCount(count) : 'Gosto'}
      </button>
      <button
        onClick={() => uid && togglePhotoSave(uid, photo.id, isSaved).catch(() => toast.error('Sem ligação.'))}
        aria-pressed={isSaved}
        className="flex items-center gap-1.5 rounded-full bg-background/15 px-4 py-2.5 text-sm font-semibold transition hover:bg-background/25"
      >
        <Bookmark className={cn('size-5', isSaved && 'fill-background')} />
        {isSaved ? 'Guardada' : 'Guardar'}
      </button>
      <button
        onClick={() => {
          navigator.clipboard?.writeText(`${location.origin}/u/${username}`)
          toast.success('Link do perfil copiado!')
        }}
        className="ml-auto flex size-11 items-center justify-center rounded-full bg-background/15 transition hover:bg-background/25"
        aria-label="Copiar link do perfil"
      >
        <Share2 className="size-5" />
      </button>
    </footer>
  )
}
