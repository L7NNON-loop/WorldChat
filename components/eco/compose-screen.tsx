'use client'

import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Image as ImageIcon,
  ImagePlus,
  MapPin,
  Music2,
  Wallet,
  X,
} from 'lucide-react'
import { createPost, createStory } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { goBackOr } from '@/lib/back'
import { PLACES, PHOTO_FILTERS, TEXT_BACKGROUNDS, formatMT, photoFilterById, photoFilterCss, safeMediaFilter } from '@/lib/constants'
import { takeComposeDraft } from '@/lib/compose-draft'
import { isDecodableImage, UNREADABLE_IMAGE_MESSAGE } from '@/lib/image-decode'
import { renderFilteredImage } from '@/lib/image-edit'
import { useRtdb, useWalletBalance } from '@/lib/hooks'
import type { PostTextStyle, StoryMusic, TextSize } from '@/lib/types'
import { uploadMedia } from '@/lib/upload'
import { cn } from '@/lib/utils'
import { BalanceCard } from './balance-card'
import { CameraCapture } from './camera-capture'
import { MusicPill } from './music-chip'
import { MusicPicker } from './music-picker'
import { Processing } from './modal'
import { textAlignClass, textFontClass, textSizeClass } from './text-post'

export type ComposeMode = 'photo' | 'story' | 'text' | 'balance'

const TITLES: Record<ComposeMode, string> = {
  photo: 'Nova publicação',
  story: 'Nova história',
  text: 'Novo texto',
  balance: 'Publicar saldo',
}

const SUBTITLES: Record<ComposeMode, string> = {
  photo: 'Escolha a foto, o filtro e escreva a legenda',
  story: 'Partilhe um momento que desaparece em 24 horas',
  text: 'Escreva o que sente e escolha o fundo',
  balance: 'Mostre o saldo da sua carteira num card',
}

const PUBLISH_LABELS: Record<ComposeMode, string> = {
  photo: 'Publicar',
  story: 'Partilhar história',
  text: 'Publicar texto',
  balance: 'Publicar saldo',
}

/** Horizontal swipeable strip of city filters, mirroring WhatsApp / Instagram photo editing. */
function FilterStrip({
  preview,
  isVideo,
  value,
  onChange,
}: {
  preview: string
  isVideo: boolean
  value: string
  onChange: (id: string) => void
}) {
  return (
    <div
      className="no-scrollbar -mx-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-3 py-1"
      role="listbox"
      aria-label="Filtros da imagem"
    >
      {PHOTO_FILTERS.map((f) => {
        const selected = value === f.id
        const css = f.css === 'none' ? undefined : f.css
        return (
          <button
            key={f.id}
            type="button"
            role="option"
            aria-selected={selected}
            onClick={() => onChange(f.id)}
            className="flex w-[66px] shrink-0 snap-start flex-col items-center gap-1.5"
          >
            <span
              className={cn(
                'block size-[66px] overflow-hidden rounded-xl border-2 bg-muted transition',
                selected ? 'border-primary ring-2 ring-primary/25' : 'border-transparent hover:border-border',
              )}
            >
              {isVideo ? (
                <span
                  className="flex size-full items-center justify-center bg-foreground text-background"
                  style={css ? { filter: css } : undefined}
                >
                  <Clapperboard className="size-5" />
                </span>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="" className="size-full object-cover" style={css ? { filter: css } : undefined} />
              )}
            </span>
            <span
              className={cn(
                'w-full truncate text-center text-[10.5px] leading-none',
                selected ? 'font-bold text-foreground' : 'text-muted-foreground',
              )}
            >
              {f.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function ComposeScreen({ mode = 'photo' }: { mode?: ComposeMode }) {
  const { user, profile } = useAuth()
  const router = useRouter()
  const wallet = useWalletBalance(user?.uid)
  const { data: payoutMethod } = useRtdb<{ method: 'mpesa' | 'emola' }>(user ? `payoutMethods/${user.uid}` : null)
  const methodLabel = payoutMethod ? (payoutMethod.method === 'mpesa' ? 'M-Pesa' : 'e-Mola') : undefined
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [location, setLocation] = useState('')
  const [music, setMusic] = useState<StoryMusic | null>(null)
  const [musicOpen, setMusicOpen] = useState(false)
  const [filterId, setFilterId] = useState(PHOTO_FILTERS[0].id)
  const [textBg, setTextBg] = useState(TEXT_BACKGROUNDS[0].id)
  const [textFont, setTextFont] = useState<PostTextStyle['font']>('display')
  const [textAlign, setTextAlign] = useState<PostTextStyle['align']>('center')
  const [textSize, setTextSize] = useState<TextSize>('md')
  const [busy, setBusy] = useState(false)
  const [busyLabel, setBusyLabel] = useState('A publicar...')
  const [cameraOpen, setCameraOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const pickIdRef = useRef(0)
  const textAreaRef = useRef<HTMLTextAreaElement>(null)
  const swipeStart = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (mode === 'text' || mode === 'balance') return
    const draft = takeComposeDraft()
    if (draft) setFile(draft.file)
    setFilterId(PHOTO_FILTERS[0].id)
  }, [mode])

  useEffect(() => {
    const el = textAreaRef.current
    if (!el || mode !== 'text') return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [mode, caption, textFont, textAlign, textSize])

  useEffect(() => {
    if (!file) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  async function pick(f: File | undefined) {
    if (!f) return
    const isImage = f.type.startsWith('image/')
    const isVideo = f.type.startsWith('video/')
    if (!isImage && !isVideo) return toast.error('Escolha uma imagem ou um vídeo da galeria.')
    const limit = isVideo ? 80 : 20
    if (f.size > limit * 1024 * 1024) return toast.error(`O ficheiro deve ter no máximo ${limit} MB.`)
    const pickId = ++pickIdRef.current
    if (isImage && !(await isDecodableImage(f))) return toast.error(UNREADABLE_IMAGE_MESSAGE)
    if (pickId !== pickIdRef.current) return
    setFile(f)
    setFilterId(PHOTO_FILTERS[0].id)
  }

  function dropFile() {
    pickIdRef.current++
    setFile(null)
    setFilterId(PHOTO_FILTERS[0].id)
  }

  function pickFromGallery() {
    inputRef.current?.click()
  }

  function openCamera() {
    // Without getUserMedia (old browsers or insecure contexts) the native
    // camera input is the only way to take a photo on mobile.
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click()
      return
    }
    setCameraOpen(true)
  }

  function stepFilter(dir: 1 | -1) {
    const idx = PHOTO_FILTERS.findIndex((f) => f.id === filterId)
    const nextIdx = Math.min(PHOTO_FILTERS.length - 1, Math.max(0, idx + dir))
    if (nextIdx !== idx) setFilterId(PHOTO_FILTERS[nextIdx].id)
  }

  function onTouchStart(e: TouchEvent) {
    const t = e.touches[0]
    swipeStart.current = { x: t.clientX, y: t.clientY }
  }

  function onTouchEnd(e: TouchEvent) {
    const start = swipeStart.current
    swipeStart.current = null
    if (!start) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy)) return
    stepFilter(dx < 0 ? 1 : -1)
  }

  const isVideoFile = Boolean(file?.type.startsWith('video/'))
  const activeFilter = photoFilterById(filterId)
  const filterCss = photoFilterCss(filterId)
  const canPublish =
    mode === 'text'
      ? caption.trim().length > 0
      : mode === 'story'
        ? Boolean(file || music)
        : mode === 'balance'
          ? Boolean(user)
          : Boolean(file)
  const captionMax = mode === 'story' ? 120 : mode === 'text' || mode === 'balance' ? 600 : 2200
  const captionPlaceholder =
    mode === 'story'
      ? 'Escreva algo na história...'
      : mode === 'text'
        ? 'O que está a pensar? Escreva o seu texto...'
        : mode === 'balance'
          ? 'Adicione uma legenda ao seu saldo (opcional)...'
          : 'Escreva uma legenda... use #hashtags e @menções'

  async function publish() {
    if (!user) return
    if (mode === 'text' && !caption.trim()) return toast.error('Escreva o seu texto antes de publicar.')
    if (mode === 'story' && !file && !music) return toast.error('Escolha uma foto, um vídeo ou adicione música à história.')
    if (mode === 'photo' && !file) return toast.error('Escolha uma foto ou vídeo da galeria.')
    setBusy(true)
    setBusyLabel(
      mode === 'story'
        ? 'A publicar a sua história...'
        : mode === 'text'
          ? 'A publicar o texto...'
          : mode === 'balance'
            ? 'A publicar o saldo...'
            : 'A preparar a publicação...',
    )
    try {
      if (mode === 'balance') {
        await createPost(user.uid, {
          type: 'balance',
          caption: caption.trim(),
          category: profile?.category ?? '',
          balance: { amount: wallet.available, method: methodLabel },
        })
        toast.success('Saldo publicado!')
      } else if (mode === 'text') {
        await createPost(user.uid, {
          type: 'text',
          caption: caption.trim(),
          category: profile?.category ?? '',
          location: location.trim(),
          music,
          textStyle: { bg: textBg, font: textFont, align: textAlign, size: textSize },
        })
        toast.success('Texto publicado!')
      } else if (mode === 'story') {
        let mediaUrl = ''
        let savedFilter: string | undefined
        if (file) {
          let toUpload = file
          if (!isVideoFile && filterCss) {
            setBusyLabel('A aplicar o filtro...')
            toUpload = await renderFilteredImage(file, filterCss)
          }
          setBusyLabel('A enviar a história...')
          mediaUrl = await uploadMedia(toUpload, 'stories', user.uid)
          savedFilter = isVideoFile ? safeMediaFilter(filterCss) : undefined
        }
        await createStory(user.uid, {
          type: file ? (isVideoFile ? 'video' : 'image') : 'music',
          mediaUrl,
          caption: caption.trim(),
          music,
          mediaFilter: savedFilter,
        })
        toast.success('História publicada! Fica visível durante 24 horas.')
      } else if (!isVideoFile) {
        let toUpload = file!
        if (filterCss) {
          setBusyLabel('A aplicar o filtro...')
          toUpload = await renderFilteredImage(file!, filterCss)
        }
        setBusyLabel('A enviar a imagem...')
        const mediaUrl = await uploadMedia(toUpload, 'posts', user.uid)
        await createPost(user.uid, {
          type: 'image',
          mediaUrl,
          caption: caption.trim(),
          category: profile?.category ?? '',
          location: location.trim(),
          music,
        })
        toast.success('Publicação partilhada!')
      } else {
        setBusyLabel('A enviar o vídeo...')
        const mediaUrl = await uploadMedia(file!, 'posts', user.uid)
        await createPost(user.uid, {
          type: 'video',
          mediaUrl,
          caption: caption.trim(),
          category: profile?.category ?? '',
          location: location.trim(),
          music,
          mediaFilter: safeMediaFilter(filterCss),
        })
        toast.success('Reel publicado!')
      }
      router.push('/')
    } catch (e) {
      toast.error((e as Error).message || 'Não foi possível publicar.')
    } finally {
      setBusy(false)
    }
  }

  const selectedBg = TEXT_BACKGROUNDS.find((b) => b.id === textBg) ?? TEXT_BACKGROUNDS[0]

  return (
    <div className={cn('mx-auto flex min-h-dvh w-full flex-col md:px-6 md:py-5', mode === 'text' ? 'max-w-2xl' : 'max-w-xl')}>
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b bg-background/95 px-3 py-2.5 backdrop-blur md:static md:rounded-2xl md:border md:px-4">
        <button
          type="button"
          onClick={() => goBackOr(router)}
          className="flex size-9 shrink-0 items-center justify-center rounded-full transition hover:bg-muted"
          aria-label="Voltar"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[15px] font-bold leading-tight">{TITLES[mode]}</h1>
          <p className="truncate text-[11px] leading-tight text-muted-foreground">{SUBTITLES[mode]}</p>
        </div>
        <button
          type="button"
          onClick={publish}
          disabled={busy || !canPublish}
          className="h-9 shrink-0 rounded-full bg-foreground px-4 text-xs font-semibold text-background transition hover:bg-foreground/90 active:scale-95 disabled:opacity-40"
        >
          {PUBLISH_LABELS[mode]}
        </button>
      </header>

      {busy ? (
        <Processing label={busyLabel} />
      ) : mode === 'balance' ? (
        <div className="flex flex-col gap-3 p-3 md:pt-4">
          <BalanceCard amount={wallet.available} method={methodLabel} className="min-h-[196px] shadow-xl shadow-primary/20" />
          <div className="flex flex-col gap-2.5 rounded-2xl border bg-card p-3.5">
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Wallet className="size-[18px]" aria-hidden />
              </span>
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                Vai publicar o saldo disponível da sua carteira neste momento (
                <strong className="font-semibold text-foreground">{formatMT(wallet.available)}</strong>). O valor fica fixo no card e
                todos podem ver.
              </p>
            </div>
            {methodLabel && (
              <span className="w-fit rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                Método de pagamento: {methodLabel}
              </span>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="balance-caption" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              Legenda (opcional)
            </label>
            <textarea
              id="balance-caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={captionMax}
              rows={3}
              placeholder={captionPlaceholder}
              className="w-full resize-none rounded-2xl border bg-muted/40 p-3 text-[15px] leading-relaxed outline-none transition placeholder:text-muted-foreground focus:border-foreground focus:bg-background"
            />
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>Use @nome para mencionar alguém.</span>
              <span className="shrink-0 tabular-nums">
                {caption.length}/{captionMax}
              </span>
            </div>
          </div>
        </div>
      ) : mode === 'text' ? (
        <div className="flex flex-col gap-3 p-3 md:pt-4">
          <div
            className="relative overflow-hidden rounded-3xl transition"
            style={{ backgroundImage: selectedBg.background, color: selectedBg.color }}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute left-5 top-1.5 font-display text-[32px] leading-none"
              style={{ color: selectedBg.quote }}
            >
              &ldquo;
            </span>
            <textarea
              ref={textAreaRef}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={captionMax}
              rows={1}
              placeholder="Escreva aqui o seu texto..."
              aria-label="Texto da publicação"
              className={cn(
                'relative z-10 block w-full resize-none overflow-hidden bg-transparent px-5 pb-12 pt-10 outline-none placeholder:opacity-50',
                textSizeClass(textSize),
                textFontClass(textFont),
                textAlignClass(textAlign),
              )}
              style={{ color: selectedBg.color }}
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 px-5 pb-3 text-[11px] font-medium"
              style={{ color: selectedBg.color }}
            >
              <span className="opacity-70">Escreva diretamente no cartão</span>
              <span className="shrink-0 tabular-nums opacity-70">
                {caption.length}/{captionMax}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3">
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Filtro de fundo</p>
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-9">
                {TEXT_BACKGROUNDS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setTextBg(b.id)}
                    aria-label={`Fundo ${b.label}`}
                    aria-pressed={textBg === b.id}
                    title={b.label}
                    className={cn(
                      'h-10 rounded-xl border-2 transition',
                      textBg === b.id
                        ? 'scale-105 border-foreground ring-2 ring-foreground/15 ring-offset-1 ring-offset-card'
                        : 'border-transparent hover:scale-105',
                    )}
                    style={{ backgroundImage: b.background }}
                  />
                ))}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">Fundo atual: <span className="font-semibold text-foreground">{selectedBg.label}</span></p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Letra</span>
                {(
                  [
                    ['display', 'Elegante'],
                    ['sans', 'Simples'],
                    ['strong', 'Forte'],
                  ] as const
                ).map(([f, label]) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTextFont(f)}
                    aria-pressed={textFont === f}
                    className={cn(
                      'h-8 rounded-full border px-3 text-[11px] font-semibold transition',
                      textFont === f ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Tamanho</span>
                {(
                  [
                    ['sm', 'Pequeno'],
                    ['md', 'Médio'],
                    ['lg', 'Grande'],
                  ] as const
                ).map(([s, label]) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setTextSize(s)}
                    aria-pressed={textSize === s}
                    className={cn(
                      'h-8 rounded-full border px-3 text-[11px] font-semibold transition',
                      textSize === s ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Alinhar</span>
                {(
                  [
                    ['center', 'Centro'],
                    ['left', 'Esquerda'],
                  ] as const
                ).map(([a, label]) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setTextAlign(a)}
                    aria-pressed={textAlign === a}
                    className={cn(
                      'h-8 rounded-full border px-3 text-[11px] font-semibold transition',
                      textAlign === a ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 rounded-2xl border bg-card p-3">
            {music && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/50 p-2">
                <MusicPill music={music} className="min-w-0" />
                <button
                  type="button"
                  onClick={() => setMusic(null)}
                  className="shrink-0 rounded-full p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  aria-label="Remover música"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setMusicOpen(true)}
              className="flex h-10 w-fit items-center gap-2 rounded-full border px-3.5 text-xs font-semibold text-foreground/85 transition hover:bg-muted hover:text-foreground"
            >
              <Music2 className="size-4 text-primary" /> {music ? 'Trocar música' : 'Adicionar música'}
            </button>
          </div>
          {musicOpen && <MusicPicker value={music} onChange={(m) => setMusic(m)} onClose={() => setMusicOpen(false)} />}
        </div>
      ) : (
        <>
          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              pick(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              pick(e.target.files?.[0])
              e.target.value = ''
            }}
          />

          <div className="flex flex-col gap-3 p-3 md:pt-4">
            {preview ? (
              <>
                <div className="on-stage relative overflow-hidden rounded-2xl bg-foreground">
                  <div
                    className="relative"
                    onTouchStart={onTouchStart}
                    onTouchEnd={onTouchEnd}
                  >
                    {isVideoFile ? (
                      <video
                        src={preview}
                        className="max-h-[52dvh] w-full object-contain"
                        style={filterCss ? { filter: filterCss } : undefined}
                        autoPlay
                        muted
                        loop
                        playsInline
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={preview}
                        alt="Pré-visualização da foto"
                        className="max-h-[52dvh] w-full object-contain"
                        style={filterCss ? { filter: filterCss } : undefined}
                        draggable={false}
                      />
                    )}
                    <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-foreground/60 px-2.5 py-1 text-[11px] font-semibold text-background backdrop-blur">
                      {activeFilter.label}
                    </span>
                    <button
                      type="button"
                      onClick={dropFile}
                      className="absolute right-2 top-2 rounded-full bg-foreground/70 p-1.5 text-background backdrop-blur"
                      aria-label="Remover ficheiro"
                    >
                      <X className="size-4" />
                    </button>
                    {!isVideoFile && (
                      <>
                        <button
                          type="button"
                          onClick={() => stepFilter(-1)}
                          className="absolute left-2 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full bg-background/80 text-foreground shadow-sm transition hover:bg-background sm:flex"
                          aria-label="Filtro anterior"
                        >
                          <ChevronLeft className="size-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => stepFilter(1)}
                          className="absolute right-2 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full bg-background/80 text-foreground shadow-sm transition hover:bg-background sm:flex"
                          aria-label="Filtro seguinte"
                        >
                          <ChevronRight className="size-5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border bg-card px-1 py-2.5">
                  <FilterStrip preview={preview} isVideo={isVideoFile} value={filterId} onChange={setFilterId} />
                  <p className="mt-1.5 px-2 text-center text-[11px] text-muted-foreground">
                    Deslize a foto para a esquerda ou direita para mudar de filtro.
                  </p>
                </div>
              </>
            ) : mode === 'story' && music ? (
              <>
                <div className="on-stage relative overflow-hidden rounded-2xl bg-foreground">
                  {music.artwork && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={music.artwork}
                      alt=""
                      aria-hidden
                      className="absolute inset-0 size-full scale-125 object-cover opacity-55 blur-2xl"
                      draggable={false}
                    />
                  )}
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-foreground/35 via-foreground/55 to-foreground/95" />
                  <div className="relative flex flex-col items-center gap-4 px-6 py-9 text-center text-background">
                    <span className="relative size-32 shrink-0 overflow-hidden rounded-full bg-background/15 shadow-xl ring-4 ring-background/25 sm:size-36">
                      {music.artwork ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={music.artwork} alt="" className="size-full object-cover" draggable={false} />
                      ) : (
                        <span className="flex size-full items-center justify-center">
                          <Music2 className="size-10" strokeWidth={1.5} aria-hidden />
                        </span>
                      )}
                      <span
                        aria-hidden
                        className="absolute left-1/2 top-1/2 flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-background/40 bg-foreground/70"
                      >
                        <span className="size-1.5 rounded-full bg-background/70" />
                      </span>
                    </span>
                    <span className="min-w-0 max-w-full">
                      <span className="block truncate font-display text-base font-bold leading-tight">{music.title}</span>
                      <span className="block truncate text-xs text-background/70">{music.artist}</span>
                    </span>
                    <span className="rounded-full bg-background/15 px-3 py-1 text-[11px] font-semibold backdrop-blur">
                      História só com música
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={pickFromGallery}
                    className="flex h-10 items-center gap-2 rounded-full border px-4 text-[12px] font-semibold transition hover:bg-muted active:scale-95"
                  >
                    <ImageIcon className="size-4" /> Adicionar foto ou vídeo
                  </button>
                  <button
                    type="button"
                    onClick={openCamera}
                    className="flex h-10 items-center gap-2 rounded-full border px-4 text-[12px] font-semibold transition hover:bg-muted active:scale-95"
                  >
                    <Camera className="size-4" /> Tirar foto
                  </button>
                </div>
              </>
            ) : (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  pick(e.dataTransfer.files[0])
                }}
                className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border px-4 transition hover:border-foreground/40"
              >
                <ImagePlus className="size-9 text-muted-foreground" strokeWidth={1.4} />
                <span className="text-center font-display text-[15px] font-semibold">Escolha da galeria ou tire uma foto</span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={pickFromGallery}
                    className="flex h-10 items-center gap-2 rounded-full bg-foreground px-4 text-[12px] font-semibold text-background transition hover:bg-foreground/90 active:scale-95"
                  >
                    <ImageIcon className="size-4" /> Abrir galeria
                  </button>
                  <button
                    type="button"
                    onClick={openCamera}
                    className="flex h-10 items-center gap-2 rounded-full border px-4 text-[12px] font-semibold transition hover:bg-muted active:scale-95"
                  >
                    <Camera className="size-4" /> Tirar foto
                  </button>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {mode === 'story' ? 'A história fica visível durante 24 horas' : 'Pode escolher uma foto ou um vídeo'}
                </span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="compose-caption" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                {mode === 'story' ? 'Texto da história' : 'Legenda'}
              </label>
              <textarea
                id="compose-caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={captionMax}
                rows={mode === 'story' ? 2 : 4}
                placeholder={captionPlaceholder}
                className="w-full resize-none rounded-2xl border bg-muted/40 p-3 text-[15px] leading-relaxed outline-none transition placeholder:text-muted-foreground focus:border-foreground focus:bg-background"
              />
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>Use @nome para mencionar alguém.</span>
                <span className="shrink-0 tabular-nums">
                  {caption.length}/{captionMax}
                </span>
              </div>
            </div>

            {mode === 'photo' && (
              <div className="flex flex-col gap-1.5">
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <label className="sr-only" htmlFor="post-location">
                    Localização
                  </label>
                  <input
                    id="post-location"
                    list="places-mz"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    maxLength={60}
                    placeholder="Adicionar localização (ex: Maputo)"
                    className="h-11 w-full rounded-2xl border bg-muted/40 pl-9 pr-9 text-sm outline-none transition placeholder:text-muted-foreground focus:border-foreground focus:bg-background"
                  />
                  <datalist id="places-mz">
                    {PLACES.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                  {location && (
                    <button
                      type="button"
                      onClick={() => setLocation('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted"
                      aria-label="Remover localização"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2.5 rounded-2xl border bg-card p-3">
              {music && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/50 p-2">
                  <MusicPill music={music} className="min-w-0" />
                  <button
                    type="button"
                    onClick={() => setMusic(null)}
                    className="shrink-0 rounded-full p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                    aria-label="Remover música"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => setMusicOpen(true)}
                className="flex h-10 w-fit items-center gap-2 rounded-full border px-3.5 text-xs font-semibold text-foreground/85 transition hover:bg-muted hover:text-foreground"
              >
                <Music2 className="size-4 text-primary" /> {music ? 'Trocar música' : 'Adicionar música'}
              </button>
            </div>

            <p className="rounded-2xl bg-muted/50 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
              {mode === 'story'
                ? 'As histórias desaparecem após 24 horas. Pode publicar só com música, ou juntar uma foto, um vídeo, filtro e texto.'
                : 'Escolha um filtro antes de publicar. A imagem final é guardada já com o filtro aplicado.'}
            </p>
          </div>

          {musicOpen && <MusicPicker value={music} onChange={(m) => setMusic(m)} onClose={() => setMusicOpen(false)} />}
        </>
      )}

      {cameraOpen && (
        <CameraCapture
          onClose={() => setCameraOpen(false)}
          onCapture={(f) => {
            setCameraOpen(false)
            void pick(f)
          }}
          onPickGallery={() => {
            setCameraOpen(false)
            pickFromGallery()
          }}
          onUseDeviceCamera={() => {
            setCameraOpen(false)
            cameraInputRef.current?.click()
          }}
        />
      )}
    </div>
  )
}
