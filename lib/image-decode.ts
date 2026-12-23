'use client'

export const UNREADABLE_IMAGE_MESSAGE =
  'Não foi possível abrir esta imagem. Pode estar danificada ou num formato não suportado (como HEIC). Experimente enviá-la em JPG ou PNG.'

export type DecodedImage = {
  source: CanvasImageSource
  width: number
  height: number
  release: () => void
}

function decodeWithImageElement(file: Blob): Promise<DecodedImage> {
  const url = URL.createObjectURL(file)
  return new Promise<DecodedImage>((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    const fail = () => {
      URL.revokeObjectURL(url)
      reject(new Error(UNREADABLE_IMAGE_MESSAGE))
    }
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) return fail()
      resolve({
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        release: () => URL.revokeObjectURL(url),
      })
    }
    img.onerror = fail
    img.src = url
  })
}

/**
 * Decodes an image file for canvas use. createImageBitmap is fastest but
 * Chromium rejects some formats (e.g. HEIC) that <img> can still render, so we
 * fall back to an image element before reporting the file as unreadable.
 */
export async function decodeImage(file: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close?.(),
      }
    } catch {
      // fall through to the <img> decoder below
    }
  }
  return decodeWithImageElement(file)
}

export async function isDecodableImage(file: Blob): Promise<boolean> {
  try {
    const decoded = await decodeImage(file)
    decoded.release()
    return true
  } catch {
    return false
  }
}
