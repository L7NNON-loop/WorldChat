'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Check, Music2, Pause, Play, Search, X } from 'lucide-react'
import type { StoryMusic } from '@/lib/types'
import { cn } from '@/lib/utils'

type ItunesTrack = { trackId: number; trackName: string; artistName: string; previewUrl?: string; artworkUrl100?: string }

const artworkOf = (t: ItunesTrack) => (t.artworkUrl100 ?? '').replace('100x100', '400x400')

const IDEAS = ['Amapiano', 'Afrobeats', 'Hip-hop MZ', 'Marrabenta', 'Zouk', 'Gospel', 'Kizomba', 'Sertanejo']

/**
 * Full-screen music library: search the iTunes catalogue, preview tracks and
 * attach one to the post. Rendered as its own screen over the composer.
 */
export function MusicPicker({
  value,
  onChange,
  onClose,
}: {
  value: StoryMusic | null
  onChange: (m: StoryMusic | null) => void
  onClose: () => void
}) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<ItunesTrack[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [retry, setRetry] = useState(0)
  const [playing, setPlaying] = useState<string | null>(null)
  const [selected, setSelected] = useState<StoryMusic | null>(value)
  const audio = useRef<HTMLAudioElement | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      audio.current?.pause()
    }
  }, [onClose])

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      setResults([])
      setStatus('idle')
      return
    }
    setStatus('loading')
    const controller = new AbortController()
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=24`,
          { signal: controller.signal },
        )
        if (!res.ok) throw new Error('itunes')
        const json = await res.json()
        setResults(((json.results ?? []) as ItunesTrack[]).filter((x) => x.previewUrl).slice(0, 20))
        setStatus('done')
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setStatus('error')
      }
    }, 400)
    return () => {
      controller.abort()
      clearTimeout(t)
    }
  }, [q, retry])

  function toggle(url: string) {
    if (playing === url) {
      audio.current?.pause()
      return setPlaying(null)
    }
    audio.current?.pause()
    const a = new Audio(url)
    audio.current = a
    a.onended = () => setPlaying(null)
    a.play()
      .then(() => setPlaying(url))
      .catch(() => setPlaying(null))
  }

  function pick(t: ItunesTrack) {
    if (!t.previewUrl) return
    const next: StoryMusic = {
      title: t.trackName,
      artist: t.artistName,
      preview: t.previewUrl,
      artwork: artworkOf(t),
    }
    setSelected((cur) => (cur?.preview === next.preview ? cur : next))
  }

  function confirm() {
    audio.current?.pause()
    setPlaying(null)
    onChange(selected)
    onClose()
  }

  function removeMusic() {
    audio.current?.pause()
    setPlaying(null)
    setSelected(null)
    onChange(null)
    onClose()
  }

  if (typeof document === 'undefined') return null
  const hasCurrentTrack = Boolean(value && value.preview !== selected?.preview)

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-background text-foreground animate-in fade-in slide-in-from-bottom-4 duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Escolher música"
    >
      <header className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] md:px-6">
        <button
          type="button"
          onClick={onClose}
          className="flex size-10 shrink-0 items-center justify-center rounded-full transition hover:bg-muted active:scale-95"
          aria-label="Voltar"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-lg font-bold leading-tight">Música</h1>
          <p className="truncate text-xs text-muted-foreground">Pesquise, ouça e escolha a banda sonora</p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-2xl shrink-0 px-4 pb-3 md:px-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <label className="sr-only" htmlFor="music-q">
            Pesquisar música ou artista
          </label>
          <input
            ref={inputRef}
            id="music-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Música, artista ou álbum"
            autoComplete="off"
            autoFocus
            enterKeyHint="search"
            className="h-13 w-full rounded-2xl border border-border bg-muted/50 pl-12 pr-12 text-base outline-none transition placeholder:text-muted-foreground focus:border-primary focus:bg-background"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ('')
                inputRef.current?.focus()
              }}
              className="absolute right-3 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
              aria-label="Limpar pesquisa"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-2xl px-4 pb-36 md:px-6">
          {status === 'idle' && (
            <div className="flex flex-col gap-5 pt-3">
              <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed px-6 py-8 text-center">
                <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Music2 className="size-6" />
                </span>
                <p className="font-display text-base font-semibold">Qual é o som do seu momento?</p>
                <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
                  Escreva o nome de uma música ou artista. Pode ouvir antes de escolher.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Sugestões para pesquisar</p>
                <div className="flex flex-wrap gap-2">
                  {IDEAS.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => setQ(idea)}
                      className="h-9 rounded-full border px-3.5 text-xs font-semibold transition hover:border-primary hover:bg-primary/5 hover:text-primary active:scale-95"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {status === 'loading' && (
            <ul className="flex flex-col gap-2 pt-2" aria-label="A pesquisar">
              {Array.from({ length: 5 }).map((_, i) => (
                <li key={i} className="flex items-center gap-3 p-2">
                  <span className="size-14 shrink-0 animate-pulse rounded-xl bg-muted" />
                  <span className="flex flex-1 flex-col gap-2">
                    <span className="h-3.5 w-2/3 animate-pulse rounded-full bg-muted" />
                    <span className="h-3 w-1/3 animate-pulse rounded-full bg-muted" />
                  </span>
                </li>
              ))}
            </ul>
          )}

          {status === 'error' && (
            <div className="mt-6 flex flex-col items-center gap-3 rounded-3xl border border-dashed p-8 text-center">
              <p className="text-sm text-muted-foreground">Não foi possível pesquisar. Verifique a ligação à internet.</p>
              <button
                type="button"
                onClick={() => setRetry((n) => n + 1)}
                className="h-9 rounded-full bg-foreground px-4 text-xs font-semibold text-background"
              >
                Tentar novamente
              </button>
            </div>
          )}

          {status === 'done' && results.length === 0 && (
            <div className="mt-6 rounded-3xl border border-dashed p-8 text-center">
              <p className="text-sm font-semibold">Nenhuma música encontrada</p>
              <p className="mt-1 text-sm text-muted-foreground">Tente outro nome de música ou artista.</p>
            </div>
          )}

          {status === 'done' && results.length > 0 && (
            <ul className="flex flex-col gap-1 pt-1">
              {results.map((t) => {
                const isSelected = selected?.preview === t.previewUrl
                const isPlaying = playing === t.previewUrl
                return (
                  <li
                    key={t.trackId}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl p-2 transition',
                      isSelected ? 'bg-primary/10 ring-1 ring-primary/30' : 'hover:bg-muted/60',
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={artworkOf(t)} alt="" className="size-14 shrink-0 rounded-xl object-cover shadow-sm" loading="lazy" />
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => pick(t)}>
                      <span className="block truncate text-sm font-semibold leading-snug">{t.trackName}</span>
                      <span className="block truncate text-xs text-muted-foreground">{t.artistName}</span>
                    </button>
                    {isSelected && <Check className="size-4 shrink-0 text-primary" aria-label="Selecionada" />}
                    <button
                      type="button"
                      onClick={() => t.previewUrl && toggle(t.previewUrl)}
                      className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-full transition active:scale-95',
                        isPlaying ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-foreground hover:text-background',
                      )}
                      aria-label={isPlaying ? `Pausar ${t.trackName}` : `Ouvir ${t.trackName}`}
                    >
                      {isPlaying ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {(selected || hasCurrentTrack) && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="pointer-events-auto flex w-full max-w-2xl flex-col gap-3 rounded-3xl border bg-card/95 p-3 shadow-2xl shadow-foreground/20 backdrop-blur-xl sm:flex-row sm:items-center">
            {selected ? (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="relative size-11 shrink-0 overflow-hidden rounded-xl bg-muted">
                    {selected.artwork && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={selected.artwork} alt="" className="size-full object-cover" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{selected.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{selected.artist}</span>
                  </span>
                  {value && (
                    <button
                      type="button"
                      onClick={removeMusic}
                      className="ml-auto flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-destructive"
                      aria-label="Remover música"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={confirm}
                  className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-semibold text-background transition hover:bg-foreground/90 active:scale-[0.99]"
                >
                  <Check className="size-4" /> Usar esta música
                </button>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">Escolha uma música nos resultados para a adicionar.</p>
                <button
                  type="button"
                  onClick={removeMusic}
                  className="flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-semibold text-destructive transition hover:bg-destructive/10"
                >
                  <X className="size-4" /> Remover música atual
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}
