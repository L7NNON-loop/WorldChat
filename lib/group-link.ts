const LINK_RE = /(?:https?:\/\/|\/)?chat\.(?:worldchat|ecochat)\/([A-Za-z0-9_-]{6,64})/g

export const GROUP_LINK_HOST = 'chat.worldchat'

export const isGroupId = (id: string) => /^[A-Za-z0-9_-]{6,64}$/.test(id)

export const groupInvitePath = (id: string) => `/${GROUP_LINK_HOST}/${id}`

export const groupInviteUrl = (id: string, origin?: string) =>
  origin ? `${origin.replace(/\/+$/, '')}${groupInvitePath(id)}` : `${GROUP_LINK_HOST}/${id}`

/** Reads invite ids from both the current chat.worldchat host and legacy chat.ecochat links. */
export function extractGroupLinkIds(text: string): string[] {
  const ids: string[] = []
  for (const match of text.matchAll(LINK_RE)) {
    if (!ids.includes(match[1])) ids.push(match[1])
  }
  return ids
}

export type TextSegment = { type: 'text'; value: string } | { type: 'group'; value: string; groupId: string }

/** Splits free text into plain segments and WorldChat group-invite links. */
export function splitGroupLinks(text: string): TextSegment[] {
  const out: TextSegment[] = []
  let last = 0
  for (const match of text.matchAll(LINK_RE)) {
    const start = match.index ?? 0
    if (start > last) out.push({ type: 'text', value: text.slice(last, start) })
    out.push({ type: 'group', value: match[0], groupId: match[1] })
    last = start + match[0].length
  }
  if (last < text.length) out.push({ type: 'text', value: text.slice(last) })
  return out
}

/** Removes invite links from text, leaving the rest of the message readable. */
export function stripGroupLinks(text: string): string {
  return text.replace(LINK_RE, '').replace(/[ \t]+\n/g, '\n').trim()
}

/** Pulls the first invite id out of a bio link like "chat.worldchat/abc123". */
export function groupIdFromLink(link: string): string | null {
  const ids = extractGroupLinkIds(link)
  return ids[0] ?? null
}
