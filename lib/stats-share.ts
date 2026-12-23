import type { PostStats, StatKey } from './types'

export type SharedStats = Record<StatKey, number>

const PREFIX = '[[worldstats:'
const SUFFIX = ']]'
const KEYS: StatKey[] = ['views', 'likes', 'comments', 'followers', 'posts']

function toBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(value: string): string {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function clampCount(value: unknown): number {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return 0
  return Math.min(999_999_999, Math.floor(number))
}

export function fullStats(stats: Partial<PostStats> | null | undefined): SharedStats {
  return {
    views: clampCount(stats?.views),
    likes: clampCount(stats?.likes),
    comments: clampCount(stats?.comments),
    followers: clampCount(stats?.followers),
    posts: clampCount(stats?.posts),
  }
}

/** A short opaque marker stored as the message/comment text and rendered back as a live card. */
export function encodeStatsToken(stats: Partial<PostStats>): string {
  const clean = fullStats(stats)
  const compact = KEYS.map((key) => clean[key]).join('.')
  return `${PREFIX}${toBase64Url(compact)}${SUFFIX}`
}

export function decodeStatsToken(text: string | null | undefined): SharedStats | null {
  const value = (text ?? '').trim()
  if (!value.startsWith(PREFIX) || !value.endsWith(SUFFIX)) return null
  try {
    const payload = value.slice(PREFIX.length, -SUFFIX.length)
    const parts = fromBase64Url(payload).split('.')
    if (parts.length !== KEYS.length) return null
    const stats = {} as SharedStats
    KEYS.forEach((key, index) => {
      stats[key] = clampCount(parts[index])
    })
    return stats
  } catch {
    return null
  }
}

export function statsPreviewLabel(stats: SharedStats): string {
  return `Estatísticas partilhadas · ${stats.followers} seguidores · ${stats.views} visualizações`
}
