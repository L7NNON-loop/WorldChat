export type ComposeDraft = { file: File; kind: 'image' | 'video' }

// Keeps a file picked from the feed's gallery shortcut while the app navigates
// to the composer screen, since File objects cannot travel in the URL.
let draft: ComposeDraft | null = null

export function setComposeDraft(file: File) {
  draft = { file, kind: file.type.startsWith('video/') ? 'video' : 'image' }
}

export function takeComposeDraft(): ComposeDraft | null {
  const current = draft
  draft = null
  return current
}
