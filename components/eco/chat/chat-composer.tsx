'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { BarChart3, Camera, FileText, Image as ImageIcon, Mic, Plus, Send, Smile, Square, X } from 'lucide-react'
import { sendMessage, setRecording, setTyping } from '@/lib/api'
import { formatDuration, formatFileSize } from '@/lib/constants'
import type { Message } from '@/lib/types'
import { uploadMedia } from '@/lib/upload'
import { cn } from '@/lib/utils'
import { CameraCapture } from '../camera-capture'
import { Modal } from '../modal'
import { messagePreview } from './message-bubble'

type Pending = { file: File; kind: 'image' | 'document'; previewUrl?: string }
type RecordedAudio = { blob: Blob; url: string; durationMs: number }

const DOC_ACCEPT =
  '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,application/zip'

const MAX_VOICE_MS = 5 * 60 * 1000

const STICKERS = ['😂', '❤️', '🔥', '🥰', '😍', '👏', '🙌', '😎', '🤩', '😭', '😮', '🤔', '🥳', '💯', '✨', '🌱', '🌍', '💚']

export function ChatComposer({
  chatId,
  uid,
  members,
  replyTo,
  onCancelReply,
  replyAuthorName,
  disabled,
  disabledNote,
}: {
  chatId: string
  uid: string
  members: string[]
  replyTo?: Message | null
  onCancelReply?: () => void
  replyAuthorName?: string
  disabled?: boolean
  disabledNote?: string
}) {
  const [text, setText] = useState('')
  const [pending, setPending] = useState<Pending | null>(null)
  const [audio, setAudio] = useState<RecordedAudio | null>(null)
  const [isRecording, setIsRecording] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [stickerOpen, setStickerOpen] = useState(false)
  const [pollOpen, setPollOpen] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [sending, setSending] = useState(false)

  const imageInput = useRef<HTMLInputElement>(null)
  const docInput = useRef<HTMLInputElement>(null)
  const captureInput = useRef<HTMLInputElement>(null)
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const mediaRecorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const chunks = useRef<Blob[]>([])
  const recordStart = useRef(0)
  const recordTick = useRef<ReturnType<typeof setInterval>>(undefined)
  const discardAudio = useRef(false)
  const pendingRef = useRef<Pending | null>(null)
  const audioRef = useRef<RecordedAudio | null>(null)
  pendingRef.current = pending
  audioRef.current = audio

  function dropPreview(p: Pending | null) {
    if (p?.previewUrl) URL.revokeObjectURL(p.previewUrl)
  }

  function dropAudio(a: RecordedAudio | null) {
    if (a) URL.revokeObjectURL(a.url)
  }

  function clearRecTimer() {
    if (recordTick.current) {
      clearInterval(recordTick.current)
      recordTick.current = undefined
    }
  }

  function stopStream() {
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }

  useEffect(() => {
    return () => {
      clearTimeout(typingTimer.current)
      clearRecTimer()
      const rec = mediaRecorder.current
      if (rec && rec.state !== 'inactive') {
        discardAudio.current = true
        rec.stop()
      }
      stopStream()
      dropPreview(pendingRef.current)
      dropAudio(audioRef.current)
      setTyping(chatId, uid, false)
      setRecording(chatId, uid, false)
    }
  }, [chatId, uid])

  if (disabled) {
    return (
      <div className="border-t bg-muted/40 px-4 py-4 text-center text-sm text-muted-foreground">
        {disabledNote ?? 'Não é possível enviar mensagens nesta conversa.'}
      </div>
    )
  }

  function onText(v: string) {
    setText(v)
    setTyping(chatId, uid, true)
    clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() => setTyping(chatId, uid, false), 2000)
  }

  function pickImage(f?: File) {
    if (!f) return
    if (!f.type.startsWith('image/')) return toast.error('Escolha uma imagem (JPG, PNG ou WebP).')
    if (f.size > 20 * 1024 * 1024) return toast.error('A imagem deve ter no máximo 20 MB.')
    dropPreview(pending)
    setPending({ file: f, kind: 'image', previewUrl: URL.createObjectURL(f) })
    setMenuOpen(false)
  }

  function pickDocument(f?: File) {
    if (!f) return
    if (f.size > 25 * 1024 * 1024) return toast.error('O documento deve ter no máximo 25 MB.')
    dropPreview(pending)
    setPending({ file: f, kind: 'document' })
    setMenuOpen(false)
  }

  function clearPending() {
    dropPreview(pending)
    setPending(null)
  }

  const replyPayload = replyTo
    ? { id: replyTo.id, uid: replyTo.uid, kind: replyTo.kind ?? 'text', text: messagePreview(replyTo) }
    : undefined

  async function sendPending() {
    if (!pending || sending) return
    setSending(true)
    try {
      if (pending.kind === 'image') {
        const mediaUrl = await uploadMedia(pending.file, 'chat-images', uid, { maxSize: 1600 })
        await sendMessage(
          chatId,
          uid,
          { kind: 'image', mediaUrl, text: text.trim(), mimeType: 'image/jpeg', fileSize: pending.file.size, replyTo: replyPayload },
          members,
        )
        setText('')
      } else {
        const mediaUrl = await uploadMedia(pending.file, 'chat-docs', uid)
        await sendMessage(
          chatId,
          uid,
          {
            kind: 'document',
            mediaUrl,
            fileName: pending.file.name,
            fileSize: pending.file.size,
            mimeType: pending.file.type,
            replyTo: replyPayload,
          },
          members,
        )
      }
      setTyping(chatId, uid, false)
      clearPending()
      onCancelReply?.()
    } catch (e) {
      toast.error((e as Error).message || 'Não foi possível enviar o ficheiro.')
    } finally {
      setSending(false)
    }
  }

  async function sendAudio() {
    if (!audio || sending) return
    setSending(true)
    try {
      const ext = audio.blob.type.includes('mp4') ? 'm4a' : audio.blob.type.includes('ogg') ? 'ogg' : 'webm'
      const file = new File([audio.blob], `nota-voz-${Date.now()}.${ext}`, {
        type: audio.blob.type || 'audio/webm',
      })
      const mediaUrl = await uploadMedia(file, 'chat-audio', uid)
      await sendMessage(
        chatId,
        uid,
        {
          kind: 'audio',
          mediaUrl,
          durationMs: audio.durationMs,
          mimeType: file.type,
          fileSize: file.size,
          fileName: 'Mensagem de voz',
          replyTo: replyPayload,
        },
        members,
      )
      dropAudio(audio)
      setAudio(null)
      onCancelReply?.()
    } catch (e) {
      toast.error((e as Error).message || 'Não foi possível enviar o áudio.')
    } finally {
      setSending(false)
    }
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (sending) return
    if (pending) return sendPending()
    const clean = text.trim()
    if (!clean) return
    setText('')
    setTyping(chatId, uid, false)
    setSending(true)
    try {
      await sendMessage(chatId, uid, { text: clean, replyTo: replyPayload }, members)
      onCancelReply?.()
    } catch {
      toast.error('Não foi possível enviar. Verifique a ligação.')
      setText(clean)
    } finally {
      setSending(false)
    }
  }

  async function sendSticker(emoji: string) {
    if (sending) return
    setStickerOpen(false)
    setSending(true)
    try {
      await sendMessage(chatId, uid, { text: emoji, replyTo: replyPayload }, members)
      onCancelReply?.()
    } catch {
      toast.error('Não foi possível enviar a figurinha.')
    } finally {
      setSending(false)
    }
  }

  async function startRecording() {
    if (isRecording || sending) return
    setMenuOpen(false)
    setPollOpen(false)
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('unsupported')
      const media = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.current = media
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : ''
      const rec = mime ? new MediaRecorder(media, { mimeType: mime }) : new MediaRecorder(media)
      mediaRecorder.current = rec
      chunks.current = []
      discardAudio.current = false
      recordStart.current = Date.now()
      setElapsed(0)
      rec.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data)
      }
      rec.onstop = () => {
        const durationMs = Date.now() - recordStart.current
        const type = rec.mimeType || mime || 'audio/webm'
        clearRecTimer()
        stopStream()
        setRecording(chatId, uid, false)
        setIsRecording(false)
        mediaRecorder.current = null
        if (discardAudio.current) {
          discardAudio.current = false
          chunks.current = []
          return
        }
        const blob = new Blob(chunks.current, { type })
        chunks.current = []
        if (!blob.size) return toast.error('Não foi possível gravar o áudio.')
        const recorded: RecordedAudio = { blob, url: URL.createObjectURL(blob), durationMs }
        setAudio((prev) => {
          dropAudio(prev)
          return recorded
        })
      }
      rec.start(250)
      setIsRecording(true)
      setRecording(chatId, uid, true)
      recordTick.current = setInterval(() => {
        const ms = Date.now() - recordStart.current
        setElapsed(ms)
        if (ms >= MAX_VOICE_MS) {
          stopRecording(false)
        } else if (Math.floor(ms / 5000) !== Math.floor((ms - 350) / 5000)) {
          setRecording(chatId, uid, true)
        }
      }, 300)
    } catch (e) {
      stopStream()
      const err = e as Error
      toast.error(
        err?.name === 'NotAllowedError'
          ? 'Permissão do microfone negada. Autorize o microfone para gravar áudio.'
          : 'Não foi possível aceder ao microfone neste dispositivo.',
      )
    }
  }

  function stopRecording(discard = false) {
    discardAudio.current = discard
    clearRecTimer()
    const rec = mediaRecorder.current
    if (rec && rec.state !== 'inactive') {
      rec.stop()
      return
    }
    stopStream()
    setIsRecording(false)
    setRecording(chatId, uid, false)
  }

  if (isRecording) {
    return (
      <div className="flex items-center gap-3 border-t bg-destructive/5 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => stopRecording(true)}
          className="flex size-11 items-center justify-center rounded-full bg-muted text-foreground transition hover:bg-muted/70"
          aria-label="Cancelar gravação"
        >
          <X className="size-5" />
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-2.5" role="status" aria-live="polite">
          <span className="relative flex size-3">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-destructive opacity-75" />
            <span className="relative inline-flex size-3 rounded-full bg-destructive" />
          </span>
          <span className="font-display text-sm font-semibold tabular-nums">{formatDuration(elapsed)}</span>
          <span className="truncate text-xs text-muted-foreground">A gravar áudio…</span>
        </div>
        <button
          type="button"
          onClick={() => stopRecording(false)}
          className="flex h-11 items-center gap-2 rounded-full bg-foreground px-4 text-sm font-semibold text-background"
          aria-label="Terminar gravação"
        >
          <Square className="size-4 fill-current" /> Parar
        </button>
      </div>
    )
  }

  if (audio) {
    return (
      <div className="flex flex-col gap-2 border-t p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2.5 rounded-2xl bg-muted/60 p-2.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Mic className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold">Ouça antes de enviar</p>
            <audio controls src={audio.url} className="mt-1 h-8 w-full max-w-xs" aria-label="Pré-visualização do áudio gravado" />
          </div>
          <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">{formatDuration(audio.durationMs)}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              dropAudio(audio)
              setAudio(null)
            }}
            className="h-11 flex-1 rounded-full border text-sm font-semibold transition hover:bg-muted"
          >
            Descartar
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={sendAudio}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground transition disabled:opacity-50"
          >
            <Send className="size-4" /> {sending ? 'A enviar…' : 'Enviar áudio'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      {cameraOpen && (
        <CameraCapture
          onClose={() => setCameraOpen(false)}
          onCapture={(file) => {
            setCameraOpen(false)
            pickImage(file)
          }}
          onPickGallery={() => {
            setCameraOpen(false)
            imageInput.current?.click()
          }}
          onUseDeviceCamera={() => {
            setCameraOpen(false)
            captureInput.current?.click()
          }}
        />
      )}

      <div className="relative border-t bg-background px-3 pb-[calc(0.6rem+env(safe-area-inset-bottom))] pt-2.5">
        {stickerOpen && (
          <>
            <button
              type="button"
              className="fixed inset-0 z-10 cursor-default"
              onClick={() => setStickerOpen(false)}
              aria-label="Fechar figurinhas"
            />
            <div
              className="absolute bottom-full right-3 z-20 mb-2 w-[min(280px,calc(100vw-1.5rem))] rounded-2xl border bg-card p-2 shadow-xl"
              role="dialog"
              aria-label="Figurinhas"
            >
              <p className="px-1.5 pb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Figurinhas
              </p>
              <div className="grid grid-cols-6 gap-1">
                {STICKERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => sendSticker(s)}
                    disabled={sending}
                    className="flex aspect-square items-center justify-center rounded-xl text-[26px] leading-none transition hover:bg-muted active:scale-90 disabled:opacity-50"
                    aria-label={`Enviar figurinha ${s}`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        {replyTo && (
          <div className="mb-2 flex items-center gap-2 rounded-2xl border-l-[3px] border-primary bg-muted/60 py-1.5 pl-3 pr-1.5">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-primary">
                A responder a {replyTo.uid === uid ? 'si mesmo' : `@${replyAuthorName ?? 'membro'}`}
              </p>
              <p className="truncate text-[12px] text-muted-foreground">{messagePreview(replyTo)}</p>
            </div>
            <button
              type="button"
              onClick={onCancelReply}
              className="rounded-full p-1.5 text-muted-foreground transition hover:bg-background hover:text-foreground"
              aria-label="Cancelar resposta"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {pending && (
          <div className="mb-2 flex items-center gap-2.5 rounded-2xl bg-muted/60 p-2">
            {pending.kind === 'image' && pending.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pending.previewUrl} alt="Pré-visualização da imagem" className="size-12 shrink-0 rounded-xl object-cover" />
            ) : (
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-background text-primary">
                <FileText className="size-5" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {pending.kind === 'image' ? 'Foto pronta a enviar' : pending.file.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {pending.kind === 'image' ? 'Pode escrever uma legenda' : `Documento · ${formatFileSize(pending.file.size)}`}
              </p>
            </div>
            <button
              type="button"
              onClick={clearPending}
              className="rounded-full p-1.5 text-muted-foreground transition hover:bg-background hover:text-foreground"
              aria-label="Remover anexo"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        <form
          onSubmit={submit}
          className="flex items-center gap-0.5 rounded-[26px] border border-border/70 bg-muted/50 py-1.5 pl-1.5 pr-1.5 transition focus-within:border-primary/60 focus-within:bg-background"
        >
          <button
            type="button"
            onClick={() => setCameraOpen(true)}
            disabled={sending}
            className="flex size-9 shrink-0 items-center justify-center rounded-full brand-gradient text-primary-foreground shadow-sm transition active:scale-95 disabled:opacity-50"
            aria-label="Abrir câmara para tirar foto"
          >
            <Camera className="size-[18px]" />
          </button>

          <label className="sr-only" htmlFor={`msg-${chatId}`}>
            Mensagem
          </label>
          <input
            id={`msg-${chatId}`}
            value={text}
            onChange={(e) => onText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
            }}
            placeholder={pending?.kind === 'image' ? 'Legenda (opcional)...' : 'Mensagem...'}
            className="h-9 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground"
            maxLength={2000}
            autoComplete="off"
          />

          {text.trim() || pending ? (
            <button
              type="submit"
              disabled={sending || (!text.trim() && !pending)}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition active:scale-95 disabled:opacity-40"
              aria-label={pending ? 'Enviar anexo' : 'Enviar mensagem'}
            >
              <Send className="size-[18px]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              disabled={sending}
              className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground transition hover:bg-background active:scale-95 disabled:opacity-40"
              aria-label="Gravar áudio"
            >
              <Mic className="size-[20px]" />
            </button>
          )}

          <button
            type="button"
            onClick={() => imageInput.current?.click()}
            disabled={sending}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground transition hover:bg-background active:scale-95 disabled:opacity-40"
            aria-label="Escolher imagem da galeria"
          >
            <ImageIcon className="size-[20px]" />
          </button>

          <button
            type="button"
            onClick={() => {
              setStickerOpen((o) => !o)
              setMenuOpen(false)
            }}
            disabled={sending}
            aria-label="Figurinhas"
            aria-expanded={stickerOpen}
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-full text-foreground transition hover:bg-background active:scale-95 disabled:opacity-40',
              stickerOpen && 'bg-background',
            )}
          >
            <Smile className="size-[20px]" />
          </button>

          <div className="relative">
            {menuOpen && (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-10 cursor-default"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Fechar opções de anexo"
                />
                <div
                  className="absolute bottom-full right-0 z-20 mb-3 flex w-56 flex-col rounded-2xl border bg-card p-1.5 shadow-xl"
                  role="menu"
                  aria-label="Enviar anexo"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => docInput.current?.click()}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition hover:bg-muted"
                  >
                    <FileText className="size-5 text-primary" /> Documento
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false)
                      setPollOpen(true)
                    }}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition hover:bg-muted"
                  >
                    <BarChart3 className="size-5 text-primary" /> Sondagem
                  </button>
                </div>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuOpen((o) => !o)
                setStickerOpen(false)
              }}
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-full text-foreground transition hover:bg-background active:scale-95',
                menuOpen && 'bg-background',
              )}
              aria-label="Mais opções: documento ou sondagem"
              aria-expanded={menuOpen}
            >
              <Plus className="size-[22px]" />
            </button>
          </div>
        </form>

        <input
          ref={imageInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            pickImage(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <input
          ref={captureInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            pickImage(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <input
          ref={docInput}
          type="file"
          accept={DOC_ACCEPT}
          className="hidden"
          onChange={(e) => {
            pickDocument(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>

      <PollModal
        open={pollOpen}
        sending={sending}
        onClose={() => setPollOpen(false)}
        onSubmit={async (question, options) => {
          setSending(true)
          try {
            await sendMessage(
              chatId,
              uid,
              { kind: 'poll', poll: { question, options: options.map((t, i) => ({ id: `o${i + 1}`, text: t })) } },
              members,
            )
            setPollOpen(false)
          } catch (e) {
            toast.error((e as Error).message || 'Não foi possível enviar a sondagem.')
          } finally {
            setSending(false)
          }
        }}
      />
    </>
  )
}

function PollModal({
  open,
  sending,
  onClose,
  onSubmit,
}: {
  open: boolean
  sending: boolean
  onClose: () => void
  onSubmit: (question: string, options: string[]) => void
}) {
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [error, setError] = useState('')

  function reset() {
    setQuestion('')
    setOptions(['', ''])
    setError('')
  }

  function close() {
    if (sending) return
    reset()
    onClose()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const q = question.trim()
    const clean = options.map((o) => o.trim()).filter(Boolean)
    if (!q) return setError('Escreva a pergunta da sondagem.')
    if (clean.length < 2) return setError('Adicione pelo menos duas opções.')
    setError('')
    onSubmit(q, clean)
  }

  return (
    <Modal open={open} onClose={close} title="Nova sondagem">
      <form onSubmit={submit} className="flex flex-col gap-4 p-4 sm:p-5">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Pergunta
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={160}
            placeholder="Ex: Qual é o melhor bairro de Maputo?"
            className="h-11 rounded-xl border bg-muted/40 px-3 text-sm font-normal outline-none focus:border-primary focus:bg-background"
          />
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">Opções</legend>
          {options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <label className="sr-only" htmlFor={`poll-opt-${i}`}>
                Opção {i + 1}
              </label>
              <input
                id={`poll-opt-${i}`}
                value={o}
                onChange={(e) => setOptions((prev) => prev.map((v, idx) => (idx === i ? e.target.value : v)))}
                maxLength={80}
                placeholder={`Opção ${i + 1}`}
                className="h-11 min-w-0 flex-1 rounded-xl border bg-muted/40 px-3 text-sm outline-none focus:border-primary focus:bg-background"
              />
              {options.length > 2 && (
                <button
                  type="button"
                  onClick={() => setOptions((prev) => prev.filter((_, idx) => idx !== i))}
                  className="rounded-full p-2 text-muted-foreground transition hover:bg-muted hover:text-destructive"
                  aria-label={`Remover opção ${i + 1}`}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          ))}
          {options.length < 4 && (
            <button
              type="button"
              onClick={() => setOptions((prev) => [...prev, ''])}
              className="flex w-fit items-center gap-1.5 text-sm font-semibold text-primary transition hover:text-primary/80"
            >
              <Plus className="size-4" /> Adicionar opção
            </button>
          )}
        </fieldset>
        {error && (
          <p className="text-xs font-medium text-destructive" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={sending}
          className="h-11 rounded-full bg-primary text-sm font-semibold text-primary-foreground transition disabled:opacity-50"
        >
          {sending ? 'A enviar…' : 'Enviar sondagem'}
        </button>
      </form>
    </Modal>
  )
}
