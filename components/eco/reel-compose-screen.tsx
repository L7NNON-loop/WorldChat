'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  ArrowLeft,
  Clapperboard,
  MapPin,
  Music2,
  Play,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react'
import { createPost } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { goBackOr } from '@/lib/back'
import { PHOTO_FILTERS, PLACES, photoFilterById, photoFilterCss, safeMediaFilter } from '@/lib/constants'
import type { StoryMusic } from '@/lib/types'
import { uploadMedia } from '@/lib/upload'
import { cn } from '@/lib/utils'
import { MusicPicker } from './music-picker'

const MAX_REEL_MB = 80

/** Dedicated full-screen flow for publishing a reel, separate from the photo composer. */
export function ReelComposeScreen() {
  const { user, profile } = useAuth()
  const router = useRouter()
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [location, setLocation] = useState('')
  const [music, setMusic] = useState<StoryMusic | null>(null)
  const [musicOpen, setMusicOpen] = useState(false)
  const [filterId, setFilterId] = useState(PHOTO_FILTERS[0].id)
  const [busy, setBusy] = useState(false)
  const galleryInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!file) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const filterCss = photoFilterCss(filterId)
  const activeFilter = photoFilterById(filterId)
  const canPublish = Boolean(file) && !busy

  function pick(next: File | undefined) {
    if (!next) return
    if (!next.type.startsWith('video/')) {
      return toast.error('Para publicar um reel escolhe um vídeo. Fotos vão para o feed normal.')
    }
    if (next.size > MAX_REEL_MB * 1024 * 1024) {
      return toast.error(`O vídeo deve ter no máximo ${MAX_REEL_MB} MB.`)
    }
    setFile(next)
    setFilterId(PHOTO_FILTERS[0].id)
  }

  function dropFile() {
    setFile(null)
    setFilterId(PHOTO_FILTERS[0].id)
  }

  async function publish() {
    if (!user || busy) return
    if (!file) return toast.error('Escolha um vídeo para o teu reel.')
    setBusy(true)
    try {
      const mediaUrl = await uploadMedia(file, 'posts', user.uid)
      const id = await createPost(user.uid, {
        type: 'video',
        mediaUrl,
        caption: caption.trim(),
        category: profile?.category ?? '',
        location: location.trim(),
        music,
        mediaFilter: safeMediaFilter(filterCss),
      })
      toast.success('Reel publicado! Já está no feed de Reels.')
      router.push(`/reels#${id}`)
    } catch (error) {
      toast.error((error as Error).message || 'Não foi possível publicar o reel.')
      setBusy(false)
    }
  }

  return (
    <div className="on-stage relative min-h-dvh bg-foreground text-background">
      <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-background/10 bg-foreground/90 px-3 py-2.5 backdrop-blur md:static md:border-transparent md:px-1 md:py-4">
          <button
            type="button"
            onClick={() => goBackOr(router, '/reels')}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background/10 text-background transition hover:bg-background/20 active:scale-95"
            aria-label="Voltar"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.2em] text-background/50">Criar</p>
            <h1 className="font-display text-[15px] font-bold leading-tight">Novo reel</h1>
          </div>
          <button
            type="button"
            onClick={() => void publish()}
            disabled={!canPublish}
            className="h-9 shrink-0 rounded-full bg-background px-4 text-xs font-bold text-foreground transition hover:bg-background/90 active:scale-95 disabled:opacity-40"
          >
            {busy ? 'A publicar…' : 'Publicar reel'}
          </button>
        </header>

        <div className="flex flex-1 flex-col gap-5 px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1 md:grid md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:items-start md:gap-8 md:px-1 md:pb-6 md:pt-0">
          <section aria-label="Pré-visualização do reel" className="mx-auto w-full max-w-[282px] sm:max-w-[310px]">
            <div className="relative aspect-[9/16] w-full overflow-hidden rounded-[28px] bg-background/[0.06] shadow-[0_28px_70px_-25px_rgba(0,0,0,0.9)] ring-1 ring-background/15">
              {preview ? (
                <>
                  <video
                    src={preview}
                    className="size-full object-cover"
                    style={safeMediaFilter(filterCss) ? { filter: filterCss } : undefined}
                    autoPlay
                    muted
                    loop
                    playsInline
                  />
                  <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-foreground via-foreground/55 to-transparent" />
                  <span className="absolute left-3 top-3 rounded-full bg-foreground/65 px-2.5 py-1 text-[10px] font-bold text-background backdrop-blur">
                    {activeFilter.label}
                  </span>
                  <button
                    type="button"
                    onClick={dropFile}
                    className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-full bg-foreground/65 text-background backdrop-blur transition hover:bg-foreground/85"
                    aria-label="Remover vídeo"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                  <div className="absolute inset-x-3 bottom-3 flex flex-col gap-2">
                    <p className="line-clamp-2 text-[12.5px] font-medium leading-snug text-background drop-shadow">
                      {caption.trim() || 'A tua legenda aparece aqui…'}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-background/85">
                        <span className="flex size-6 items-center justify-center rounded-full border border-background/30 bg-background/15">
                          {profile?.avatar ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={profile.avatar} alt="" className="size-full rounded-full object-cover" />
                          ) : (
                            <span className="text-[9px] font-bold">{profile?.username?.slice(0, 1).toUpperCase() || 'W'}</span>
                          )}
                        </span>
                        @{profile?.username || 'utilizador'}
                      </span>
                      {music && (
                        <span className="flex min-w-0 items-center gap-1 rounded-full bg-foreground/55 px-2 py-1 text-[10px] font-semibold text-background backdrop-blur">
                          <Music2 className="size-3 shrink-0" aria-hidden />
                          <span className="truncate">{music.title}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex size-full flex-col items-center justify-center gap-3 px-5 text-center">
                  <span className="flex size-16 items-center justify-center rounded-full bg-background/10 text-background ring-1 ring-background/15">
                    <Clapperboard className="size-8" strokeWidth={1.5} aria-hidden />
                  </span>
                  <div className="flex flex-col gap-1">
                    <p className="font-display text-lg font-bold leading-tight text-balance">O teu reel começa aqui</p>
                    <p className="text-xs leading-relaxed text-background/60">
                      Escolhe um vídeo vertical. Podes juntar legenda, música e filtro antes de publicar.
                    </p>
                  </div>
                  <div className="mt-1 flex w-full max-w-[218px] flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => galleryInput.current?.click()}
                      className="flex h-11 items-center justify-center gap-2 rounded-full bg-background text-sm font-bold text-foreground transition hover:bg-background/90 active:scale-[0.98]"
                    >
                      <Upload className="size-[18px]" aria-hidden /> Escolher vídeo
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInput.current?.click()}
                      className="flex h-11 items-center justify-center gap-2 rounded-full border border-background/20 bg-background/10 text-sm font-bold text-background transition hover:bg-background/15 active:scale-[0.98]"
                    >
                      <Video className="size-[18px]" aria-hidden /> Gravar vídeo
                    </button>
                  </div>
                  <span className="text-[10.5px] text-background/50">Até {MAX_REEL_MB} MB · MP4, MOV ou WebM</span>
                </div>
              )}
            </div>

            <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-background/55">
              <Play className="mt-0.5 size-3.5 shrink-0 fill-current" aria-hidden />
              O vídeo reproduz sozinho quando alguém para nele. Reels de outros criadores podem render MT a quem assiste até ao fim.
            </p>
          </section>

          <section aria-label="Detalhes do reel" className="flex flex-col gap-3">
            <div className="rounded-3xl bg-background/[0.06] p-3.5 ring-1 ring-background/10">
              <div className="mb-2 flex items-center justify-between gap-2">
                <label htmlFor="reel-caption" className="text-[11px] font-bold uppercase tracking-[0.16em] text-background/60">
                  Legenda
                </label>
                <span className="text-[10.5px] tabular-nums text-background/45">{caption.length}/2200</span>
              </div>
              <textarea
                id="reel-caption"
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                maxLength={2200}
                rows={3}
                placeholder="Escreve uma legenda curta... usa #hashtags e @menções"
                className="w-full resize-none rounded-2xl border border-background/15 bg-background/[0.06] p-3 text-[15px] leading-relaxed text-background outline-none transition placeholder:text-background/35 focus:border-reward/70 focus:bg-background/10"
              />
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-background/50">
                <Sparkles className="size-3.5 shrink-0 text-reward" aria-hidden />
                Dica da WorldAI: uma pergunta na legenda costuma render mais comentários.
              </p>
            </div>

            <div className="rounded-3xl bg-background/[0.06] p-3.5 ring-1 ring-background/10">
              <p className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-background/60">Filtro</p>
              <div className="no-scrollbar -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Filtros do reel">
                {PHOTO_FILTERS.map((filter) => {
                  const selected = filter.id === filterId
                  const css = filter.css === 'none' ? undefined : filter.css
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFilterId(filter.id)}
                      className="flex w-[58px] shrink-0 flex-col items-center gap-1.5"
                    >
                      <span
                        className={cn(
                          'block size-[56px] overflow-hidden rounded-2xl border-2 bg-background/10 transition',
                          selected ? 'border-reward ring-2 ring-reward/25' : 'border-transparent hover:border-background/25',
                        )}
                      >
                        <span
                          className="flex size-full items-center justify-center bg-gradient-to-br from-primary via-accent to-reward font-display text-sm font-bold text-primary-foreground"
                          style={css ? { filter: css } : undefined}
                        >
                          Aa
                        </span>
                      </span>
                      <span
                        className={cn(
                          'w-full truncate text-center text-[10px] leading-none',
                          selected ? 'font-bold text-background' : 'text-background/50',
                        )}
                      >
                        {filter.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2.5 rounded-3xl bg-background/[0.06] p-3.5 ring-1 ring-background/10">
              {music && (
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-background/[0.07] p-1.5 pl-2.5">
                  <span className="flex min-w-0 items-center gap-2 text-xs font-semibold">
                    <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-background/15">
                      {music.artwork ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={music.artwork} alt="" className="size-full object-cover" />
                      ) : (
                        <Music2 className="size-4" aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate">{music.title}</span>
                      <span className="block truncate text-[10.5px] font-medium text-background/55">{music.artist}</span>
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setMusic(null)}
                    className="flex size-8 shrink-0 items-center justify-center rounded-full text-background/60 transition hover:bg-background/10 hover:text-background"
                    aria-label="Remover música"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => setMusicOpen(true)}
                className="flex h-10 w-fit items-center gap-2 rounded-full border border-background/20 bg-background/[0.06] px-3.5 text-xs font-semibold text-background/90 transition hover:bg-background/15"
              >
                <Music2 className="size-4 text-reward" aria-hidden /> {music ? 'Trocar música' : 'Adicionar música'}
              </button>

              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-background/45" aria-hidden />
                <label htmlFor="reel-location" className="sr-only">
                  Localização
                </label>
                <input
                  id="reel-location"
                  list="reel-places"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  maxLength={60}
                  placeholder="Localização (opcional)"
                  className="h-11 w-full rounded-2xl border border-background/15 bg-background/[0.06] pl-9 pr-9 text-sm text-background outline-none transition placeholder:text-background/35 focus:border-reward/70 focus:bg-background/10"
                />
                <datalist id="reel-places">
                  {PLACES.map((place) => (
                    <option key={place} value={place} />
                  ))}
                </datalist>
                {location && (
                  <button
                    type="button"
                    onClick={() => setLocation('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-background/50 hover:bg-background/10 hover:text-background"
                    aria-label="Remover localização"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {busy && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-foreground/85 px-6 text-center backdrop-blur-sm" role="status" aria-live="polite">
          <span className="relative flex size-16 items-center justify-center">
            <span className="absolute inset-0 animate-spin rounded-full border-2 border-background/20 border-t-reward" aria-hidden />
            <Clapperboard className="size-7 text-background" aria-hidden />
          </span>
          <div className="flex flex-col gap-1">
            <p className="font-display text-base font-bold">A publicar o teu reel…</p>
            <p className="text-xs text-background/60">Estamos a enviar o vídeo. Não feches esta janela.</p>
          </div>
        </div>
      )}

      <input
        ref={galleryInput}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(event) => {
          pick(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="video/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          pick(event.target.files?.[0])
          event.target.value = ''
        }}
      />

      {musicOpen && <MusicPicker value={music} onChange={(next) => setMusic(next)} onClose={() => setMusicOpen(false)} />}
    </div>
  )
}
