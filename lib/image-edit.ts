'use client'

import { decodeImage } from './image-decode'

/** Bakes a CSS filter chain into a new JPEG file before upload. */
export async function renderFilteredImage(file: File, css: string): Promise<File> {
  if (!css || css === 'none') return file
  const decoded = await decodeImage(file)
  let canvas: HTMLCanvasElement
  try {
    const scale = Math.min(1, 1600 / Math.max(decoded.width, decoded.height))
    canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(decoded.width * scale))
    canvas.height = Math.max(1, Math.round(decoded.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível aplicar o filtro.')
    ctx.imageSmoothingQuality = 'high'
    ctx.filter = css
    ctx.drawImage(decoded.source, 0, 0, canvas.width, canvas.height)
  } finally {
    decoded.release()
  }

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível exportar a imagem.'))), 'image/jpeg', 0.92),
  )
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'imagem'
  return new File([blob], `${baseName}-filtro.jpg`, { type: 'image/jpeg' })
}
