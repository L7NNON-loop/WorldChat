'use client'

import { decodeImage } from './image-decode'
import { getSupabase } from './supabase/client'

async function compressImage(file: File, maxSize: number, quality: number): Promise<Blob> {
  const decoded = await decodeImage(file)
  try {
    const scale = Math.min(1, maxSize / Math.max(decoded.width, decoded.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(decoded.width * scale))
    canvas.height = Math.max(1, Math.round(decoded.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível processar a imagem.')
    ctx.drawImage(decoded.source, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível processar a imagem.'))), 'image/jpeg', quality),
    )
  } finally {
    decoded.release()
  }
}

type UploadOptions = { maxSize?: number; quality?: number }

const MIME_EXT: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/zip': 'zip',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
}

/**
 * Uploads media to Supabase Storage. Photos are compressed in the browser first; posts,
 * stories, avatars, covers, chat media and documents go to the public `media` bucket, while
 * identity documents go to the private `identity` bucket and are returned as `identity:<path>`
 * references that are signed on demand.
 */
export async function uploadMedia(file: File, folder: string, uid: string, opts: UploadOptions = {}): Promise<string> {
  const maxSize = opts.maxSize ?? 1440
  const quality = opts.quality ?? 0.85
  const isImage = file.type.startsWith('image/')
  const isAudio = file.type.startsWith('audio/')
  const isVideo = file.type.startsWith('video/')
  const isIdentity = folder.startsWith('identity-')
  const body: Blob = isImage ? await compressImage(file, maxSize, quality) : file
  const extFromName = file.name.includes('.') ? file.name.split('.').pop() : ''
  const ext = isImage ? 'jpg' : (extFromName || MIME_EXT[file.type] || (isVideo ? 'mp4' : isAudio ? 'webm' : 'bin'))
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const contentType = isImage ? 'image/jpeg' : file.type || 'application/octet-stream'
  const bucket = isIdentity ? 'identity' : 'media'
  const path = isIdentity ? `${uid}/${folder}/${unique}` : `${folder}/${uid}/${unique}`
  const supabase = getSupabase()
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType, upsert: false })
  if (error) {
    const message = isVideo
      ? 'Não foi possível enviar o vídeo. Tente novamente com um ficheiro mais pequeno.'
      : isAudio
        ? 'Não foi possível enviar o áudio. Tente novamente.'
        : isImage
          ? 'Não foi possível enviar a imagem. Tente novamente.'
          : 'Não foi possível enviar o documento. Tente novamente.'
    throw new Error(message)
  }
  if (isIdentity) return `identity:${path}`
  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl
}
