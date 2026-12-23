const POST_LINK_RE =
  /(?:(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?)?\/p\/([A-Za-z0-9_-]{6,64})(?=$|[\s?#.,;:!?)\]])/gi

export const isPostId = (id: string) => /^[A-Za-z0-9_-]{6,64}$/.test(id)

export const postPath = (id: string) => `/p/${id}`

export function extractPostLinkIds(text: string): string[] {
  const ids: string[] = []
  for (const match of text.matchAll(POST_LINK_RE)) {
    if (!ids.includes(match[1])) ids.push(match[1])
  }
  return ids
}

export type PostLinkSegment =
  | { type: 'text'; value: string }
  | { type: 'post'; value: string; postId: string }

/** Splits free text into plain segments and WorldChat publication links. */
export function splitPostLinks(text: string): PostLinkSegment[] {
  const out: PostLinkSegment[] = []
  let last = 0
  for (const match of text.matchAll(POST_LINK_RE)) {
    const start = match.index ?? 0
    if (start > last) out.push({ type: 'text', value: text.slice(last, start) })
    out.push({ type: 'post', value: match[0], postId: match[1] })
    last = start + match[0].length
  }
  if (last < text.length) out.push({ type: 'text', value: text.slice(last) })
  return out
}
