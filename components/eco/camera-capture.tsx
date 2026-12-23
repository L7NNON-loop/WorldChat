'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, CameraOff, RefreshCw, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Spinner } from './modal'

type Facing = 'environment' | 'user'

type CameraError = { title: string; message: string }

function describeCameraError(error: unknown): CameraError {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return {
      title: 'Sem permissão para usar a câmara',
      message:
        'Permita o acesso à câmara nas definições do navegador e tente novamente, ou escolha uma foto da galeria.',
    }
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return {
      title: 'Câmara não encontrada',
      message: 'Não encontrámos nenhuma câmara neste dispositivo. Escolha uma foto da galeria.',
    }
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return {
      title: 'Câmara ocupada',
      message: 'A câmara está a ser usada por outra aplicação. Feche-a e tente novamente.',
    }
  }
  return {
    title: 'Não foi possível abrir a câmara',
    message: 'Tente novamente ou escolha uma foto da galeria.',
  }
}

export function CameraCapture({
  onCapture,
  onClose,
  onPickGallery,
  onUseDeviceCamera,
}: {
  onCapture: (file: File) => void
  onClose: () => void
  onPickGallery?: () => void
  onUseDeviceCamera?: () => void
}) {
  const [facing, setFacing] = useState<Facing>('environment')
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<'starting' | 'ready' | 'error'>('starting')
  const [error, setError] = useState<CameraError | null>(null)
  const [canSwitch, setCanSwitch] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  useEffect(() => {
    let cancelled = false
    let stream: MediaStream | null = null
    setStatus('starting')
    setError(null)

    ;(async () => {
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop())
          return
        }
        stream = media
        const video = videoRef.current
        if (video) {
          video.srcObject = media
          await video.play().catch(() => {})
        }
        if (cancelled) return
        setStatus('ready')
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => [])
        if (!cancelled) setCanSwitch(devices.filter((device) => device.kind === 'videoinput').length > 1)
      } catch (err) {
        if (!cancelled) {
          setError(describeCameraError(err))
          setStatus('error')
        }
      }
    })()

    return () => {
      cancelled = true
      stream?.getTracks().forEach((track) => track.stop())
      if (videoRef.current) videoRef.current.srcObject = null
    }
  }, [facing, attempt])

  const capturePhoto = useCallback(() => {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight || capturing) return
    setCapturing(true)

    const maxSide = 1600
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight))
    const width = Math.round(video.videoWidth * scale)
    const height = Math.round(video.videoHeight * scale)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      setCapturing(false)
      setError({ title: 'Não foi possível tirar a foto', message: 'Tente novamente.' })
      setStatus('error')
      return
    }
    if (facing === 'user') {
      ctx.translate(width, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(video, 0, 0, width, height)

    canvas.toBlob(
      (blob) => {
        setCapturing(false)
        if (!blob) {
          setError({ title: 'Não foi possível tirar a foto', message: 'Tente novamente.' })
          setStatus('error')
          return
        }
        onCapture(new File([blob], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' }))
      },
      'image/jpeg',
      0.92,
    )
  }, [capturing, facing, onCapture])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-foreground text-background"
      role="dialog"
      aria-modal="true"
      aria-label="Tirar foto"
    >
      <header className="flex items-center gap-2 px-3 py-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar câmara"
          className="flex size-10 items-center justify-center rounded-full bg-background/10 transition hover:bg-background/20 active:scale-95"
        >
          <X className="size-5" />
        </button>
        <h2 className="font-display text-base font-semibold">Tirar foto</h2>
        {canSwitch && status !== 'error' && (
          <button
            type="button"
            onClick={() => setFacing((current) => (current === 'environment' ? 'user' : 'environment'))}
            disabled={status === 'starting'}
            aria-label="Trocar de câmara"
            className="ml-auto flex size-10 items-center justify-center rounded-full bg-background/10 transition hover:bg-background/20 active:scale-95 disabled:opacity-40"
          >
            <RefreshCw className="size-5" />
          </button>
        )}
      </header>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          className={cn(
            'size-full object-cover transition-opacity',
            facing === 'user' && '-scale-x-100',
            status !== 'ready' && 'opacity-0',
          )}
          autoPlay
          muted
          playsInline
        />

        {status === 'starting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" role="status">
            <Spinner className="size-8" />
            <p className="text-sm font-medium text-background/80">A abrir a câmara...</p>
          </div>
        )}

        {status === 'error' && error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center" role="alert">
            <span className="flex size-14 items-center justify-center rounded-full bg-background/10">
              <CameraOff className="size-7" />
            </span>
            <h3 className="font-display text-lg font-semibold text-balance">{error.title}</h3>
            <p className="max-w-xs text-pretty text-sm leading-relaxed text-background/75">{error.message}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                className="h-10 rounded-full bg-background px-4 text-xs font-semibold text-foreground transition hover:bg-background/90 active:scale-95"
              >
                Tentar novamente
              </button>
              {onUseDeviceCamera && (
                <button
                  type="button"
                  onClick={onUseDeviceCamera}
                  className="h-10 rounded-full border border-background/30 px-4 text-xs font-semibold transition hover:bg-background/10 active:scale-95"
                >
                  Usar câmara do dispositivo
                </button>
              )}
              {onPickGallery && (
                <button
                  type="button"
                  onClick={onPickGallery}
                  className="h-10 rounded-full border border-background/30 px-4 text-xs font-semibold transition hover:bg-background/10 active:scale-95"
                >
                  Escolher da galeria
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {status !== 'error' && (
        <footer className="flex flex-col items-center gap-3 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          <button
            type="button"
            onClick={capturePhoto}
            disabled={status !== 'ready' || capturing}
            aria-label="Capturar foto"
            className="flex size-[72px] items-center justify-center rounded-full border-4 border-background/80 transition active:scale-95 disabled:opacity-40"
          >
            <span className="flex size-14 items-center justify-center rounded-full bg-background text-foreground">
              {capturing ? <Spinner className="size-5" /> : <Camera className="size-6" />}
            </span>
          </button>
          <p className="text-[11px] font-medium text-background/70">Enquadre e toque para tirar a foto</p>
        </footer>
      )}
    </div>,
    document.body,
  )
}
