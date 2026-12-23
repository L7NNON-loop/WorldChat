import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { fullStats, type SharedStats } from '@/lib/stats-share'
import type { WorldAiScreen } from '@/lib/worldai'
import {
  WORLDAI_BIO,
  WORLDAI_KEY,
  WORLDAI_NAME,
  WORLDAI_UID,
  WORLDAI_USERNAME,
  getWorldAiScreen,
} from '@/lib/worldai'

export type AiTurn = { role: 'user' | 'assistant'; content: string }

export function geminiApiKey(): string {
  const candidates = [process.env.API_GEMINI_KEY_2, process.env.API_GEMINI_KEY]
  return candidates.map((value) => (value ?? '').trim()).find((value) => /^(AIza|AQ\.)/.test(value)) ?? ''
}

/** Consecutive turns from the same side are merged so the model always sees a clean conversation. */
export function normalizeTurns(turns: AiTurn[]): AiTurn[] {
  const out: AiTurn[] = []
  for (const turn of turns) {
    if (!turn.content.trim()) continue
    const last = out[out.length - 1]
    if (last && last.role === turn.role) last.content = `${last.content}\n${turn.content}`
    else out.push({ role: turn.role, content: turn.content })
  }
  while (out.length && out[0].role === 'assistant') out.shift()
  return out
}

function jsonFromModel(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    const parsed = JSON.parse(trimmed) as unknown
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch {
    const start = trimmed.indexOf('{')
    const end = trimmed.lastIndexOf('}')
    if (start === -1 || end <= start) return null
    try {
      const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
    } catch {
      return null
    }
  }
}

/** Calls Gemini in JSON mode and returns the decoded object (or null when the model misbehaves). */
export async function callGeminiJson({
  apiKey,
  model,
  system,
  turns,
  schema,
  maxTokens = 900,
  temperature = 0.75,
  timeoutMs = 24_000,
}: {
  apiKey: string
  model: string
  system: string
  turns: AiTurn[]
  schema: Record<string, unknown>
  maxTokens?: number
  temperature?: number
  timeoutMs?: number
}): Promise<Record<string, unknown> | null> {
  const clean = normalizeTurns(turns)
  if (!clean.length) return null
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: clean.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    })),
    generationConfig: {
      temperature,
      topP: 0.92,
      maxOutputTokens: maxTokens,
      responseMimeType: 'application/json',
      responseSchema: schema,
    },
  })
  type GeminiPayload = {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>
    promptFeedback?: { blockReason?: string }
  }
  try {
    let payload: GeminiPayload | null = null
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body,
      })
      if (response.ok) {
        payload = (await response.json()) as GeminiPayload
        break
      }
      const retryable = response.status === 429 || response.status === 500 || response.status === 503
      if (retryable && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 550))
        continue
      }
      return null
    }
    if (!payload || payload.promptFeedback?.blockReason) return null
    const text = (payload.candidates?.[0]?.content?.parts ?? [])
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
    return jsonFromModel(text)
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

export function pickString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export function pickScreen(value: unknown): WorldAiScreen | null {
  return typeof value === 'string' ? (getWorldAiScreen(value) ?? null) : null
}

/** Creates the verified WorldAI profile the first time it is needed. */
export async function ensureWorldAiProfile(admin: SupabaseClient): Promise<string> {
  const { data: existing } = await admin
    .from('profiles')
    .select('id, username, verified')
    .eq('id', WORLDAI_UID)
    .maybeSingle()
  if (existing) {
    if (!existing.verified) {
      await admin.from('profiles').update({ verified: true }).eq('id', WORLDAI_UID).then(() => undefined, () => undefined)
    }
    return String(existing.username || WORLDAI_USERNAME)
  }

  let username = WORLDAI_USERNAME
  let usernameKey = WORLDAI_KEY
  const { data: taken } = await admin.from('profiles').select('id').eq('username_key', usernameKey).maybeSingle()
  if (taken && taken.id !== WORLDAI_UID) {
    username = 'WorldAI.oficial'
    usernameKey = 'worldai-oficial'
  }
  await admin.from('profiles').upsert(
    {
      id: WORLDAI_UID,
      name: WORLDAI_NAME,
      username,
      username_key: usernameKey,
      bio: WORLDAI_BIO,
      country: 'Moçambique',
      account_type: 'creator',
      verified: true,
      onboarded: true,
      onboarding_step: 5,
      online: true,
      created_at: Date.now(),
    },
    { onConflict: 'id' },
  )
  return username
}

export type AccountSnapshot = {
  username: string
  name: string
  stats: SharedStats
  walletMt: number | null
}

/** Reads the signed-in person's own numbers for the assistant's context and stats preview. */
export async function loadAccountSnapshot(admin: SupabaseClient, uid: string): Promise<AccountSnapshot | null> {
  try {
    const { data: profile } = await admin
      .from('profiles')
      .select('username, name, bonus_followers')
      .eq('id', uid)
      .maybeSingle()
    if (!profile) return null

    const [{ count: followerCount }, { data: posts }, walletResult] = await Promise.all([
      admin.from('follows').select('follower', { count: 'exact', head: true }).eq('following', uid),
      admin.from('posts').select('view_count, like_count, comment_count, bonus_views').eq('uid', uid).limit(2000),
      admin.rpc('wallet_available', { p_uid: uid }),
    ])

    const rows = (posts ?? []) as Array<{
      view_count?: number
      like_count?: number
      comment_count?: number
      bonus_views?: number
    }>
    const stats = fullStats({
      views: rows.reduce((sum, row) => sum + (Number(row.view_count) || 0) + (Number(row.bonus_views) || 0), 0),
      likes: rows.reduce((sum, row) => sum + (Number(row.like_count) || 0), 0),
      comments: rows.reduce((sum, row) => sum + (Number(row.comment_count) || 0), 0),
      followers: (followerCount ?? 0) + (Number(profile.bonus_followers) || 0),
      posts: rows.length,
    })
    const rawWallet = Number(walletResult?.data)
    return {
      username: String(profile.username ?? ''),
      name: String(profile.name ?? ''),
      stats,
      walletMt: Number.isFinite(rawWallet) ? Math.round(rawWallet * 100) / 100 : null,
    }
  } catch {
    return null
  }
}

/** Loads recent chat history for a mention, collapsing media and shared stats into readable lines. */
export async function loadChatTurns(
  admin: SupabaseClient,
  chatId: string,
  latestText: string,
): Promise<AiTurn[]> {
  const { data: rows } = await admin
    .from('messages')
    .select('uid, text, kind, poll, created_at')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: false })
    .limit(18)

  const list = [...((rows ?? []) as Array<{
    uid: string
    text: string | null
    kind: string | null
    poll: { question?: string; options?: Array<{ text?: string }> } | null
  }>)].reverse()

  const uids = [...new Set(list.map((row) => row.uid).filter((uid) => uid && uid !== WORLDAI_UID))]
  const names = new Map<string, string>()
  if (uids.length) {
    const { data: profiles } = await admin.from('profiles').select('id, username, name').in('id', uids)
    for (const profile of (profiles ?? []) as Array<{ id: string; username?: string | null; name?: string | null }>) {
      names.set(profile.id, profile.username ? `@${profile.username}` : profile.name || 'Alguém')
    }
  }

  const turns: AiTurn[] = []
  for (const row of list) {
    if (row.uid === WORLDAI_UID) {
      const text = (row.text ?? '').trim()
      if (text) turns.push({ role: 'assistant', content: text })
      continue
    }
    let text = (row.text ?? '').trim()
    if (row.kind === 'poll' && row.poll?.question) {
      text = `Sondagem: ${row.poll.question}`
    } else if (text.startsWith('[[worldstats:')) {
      text = 'Partilhou as estatísticas da conta.'
    } else if (!text) {
      text = row.kind === 'image' ? 'Enviou uma foto.' : row.kind === 'audio' ? 'Enviou um áudio.' : row.kind === 'document' ? 'Enviou um documento.' : ''
    }
    if (!text) continue
    turns.push({ role: 'user', content: `${names.get(row.uid) ?? 'Alguém'}: ${text}` })
  }

  const mentioned = latestText.trim()
  if (mentioned) {
    const last = turns[turns.length - 1]
    if (!last || last.role !== 'user' || !last.content.includes(mentioned)) {
      turns.push({ role: 'user', content: mentioned })
    }
  }
  return turns.slice(-18)
}

export type WorldAiInsert = {
  text?: string
  poll?: { question: string; options: Array<{ id: string; text: string }> } | null
}

/** Writes one or more assistant messages straight into the chat as WorldAI. */
export async function insertWorldAiMessages(
  admin: SupabaseClient,
  chatId: string,
  items: WorldAiInsert[],
): Promise<string[]> {
  const now = Date.now()
  const rows: Array<Record<string, unknown>> = []
  const ids: string[] = []
  items.forEach((item, index) => {
    const hasText = Boolean(item.text?.trim())
    if (hasText) {
      const id = `wa_${randomUUID()}`
      ids.push(id)
      rows.push({ id, chat_id: chatId, uid: WORLDAI_UID, text: item.text!.trim().slice(0, 1800), kind: 'text', created_at: now + index * 2 })
    }
    if (item.poll?.question && item.poll.options.length >= 2) {
      const id = `wa_${randomUUID()}`
      ids.push(id)
      rows.push({
        id,
        chat_id: chatId,
        uid: WORLDAI_UID,
        text: '',
        kind: 'poll',
        poll: item.poll,
        created_at: now + index * 2 + (hasText ? 1 : 0),
      })
    }
  })
  if (!rows.length) return ids
  const { error } = await admin.from('messages').insert(rows)
  if (error) throw error
  return ids
}
