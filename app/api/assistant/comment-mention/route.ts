import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { allowRequest } from '@/lib/server/rate-limit'
import { bearerUser } from '@/lib/server/auth-helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import { WORLDAI_UID, mentionsWorldAi } from '@/lib/worldai'
import { callGeminiJson, ensureWorldAiProfile, geminiApiKey, pickString, type AiTurn } from '@/lib/server/worldai'

export const runtime = 'nodejs'

const MODEL = 'gemini-3.5-flash-lite'
const MAX_TEXT = 1200

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: { reply: { type: 'STRING' } },
  required: ['reply'],
}

function commentPrompt(author: string, caption: string, asker: string): string {
  return `És a WorldAI (@WorldAI), a IA oficial verificada da WorldChat. Foste mencionada num comentário de uma publicação. Tens selo azul e uma personalidade divertida, esperta e acolhedora.

## Contexto
- Publicação de: ${author || 'alguém'}
- Descrição da publicação: ${caption ? caption.slice(0, 300) : 'Sem descrição'}
- Pessoa que te mencionou: ${asker || 'alguém'}

## Como responder
- Responde em português de Moçambique, muito curto: 1 a 2 frases (até 40 palavras). É um comentário, não uma conversa longa.
- Tem personalidade: podes rir ("haha", "😂"), fazer uma piada leve ou elogiar a publicação.
- Responde ao que foi perguntado. Em cálculos, acerta no resultado.
- Se a mensagem for apenas um cumprimento ou "@WorldAI", responde com energia e pergunta no que podes ajudar.
- Não repitas a mensagem da pessoa. Não uses Markdown (sem **, # ou tabelas) nem emojis em excesso.
- Nunca peças palavras-passe, códigos, PINs ou dados de cartão.
- Nunca digas que és um modelo de linguagem nem fales de Gemini/Google.

## Formato
Devolve APENAS JSON válido: {"reply":"..."}.`
}

async function loadCommentTurns(
  admin: SupabaseClient,
  postId: string,
  askerId: string,
  latestText: string,
): Promise<AiTurn[]> {
  const { data } = await admin
    .from('comments')
    .select('uid, text, gif, created_at')
    .eq('post_id', postId)
    .order('created_at', { ascending: false })
    .limit(14)

  const rows = [...((data ?? []) as Array<{ uid: string; text: string | null; gif: string | null }>)].reverse()
  const uids = [...new Set(rows.map((row) => row.uid).filter((uid) => uid && uid !== WORLDAI_UID))]
  const names = new Map<string, string>()
  if (uids.length) {
    const { data: profiles } = await admin.from('profiles').select('id, username, name').in('id', uids)
    for (const profile of (profiles ?? []) as Array<{ id: string; username?: string | null; name?: string | null }>) {
      names.set(profile.id, profile.username ? `@${profile.username}` : profile.name || 'Alguém')
    }
  }

  const turns: AiTurn[] = []
  for (const row of rows) {
    const text = (row.text ?? '').trim()
    if (row.uid === WORLDAI_UID) {
      if (text) turns.push({ role: 'assistant', content: text })
      continue
    }
    const content = text || (row.gif ? 'Enviou um GIF' : '')
    if (!content) continue
    turns.push({ role: 'user', content: `${names.get(row.uid) ?? 'Alguém'}: ${content}` })
  }

  const mentioned = latestText.trim()
  if (mentioned) {
    const last = turns[turns.length - 1]
    if (!last || last.role !== 'user' || !last.content.includes(mentioned)) {
      turns.push({ role: 'user', content: mentionLine(askerId, names, mentioned) })
    }
  }
  return turns.slice(-14)
}

function mentionLine(askerId: string, names: Map<string, string>, text: string) {
  return `${names.get(askerId) ?? 'Alguém'}: ${text}`
}

async function insertWorldAiComment(
  admin: SupabaseClient,
  input: { postId: string; replyTo: string | null; askerId: string; text: string },
) {
  const { error } = await admin.from('comments').insert({
    id: `wa_${randomUUID()}`,
    post_id: input.postId,
    uid: WORLDAI_UID,
    text: input.text.trim().slice(0, 900),
    gif: null,
    reply_to: input.replyTo,
    reply_to_uid: input.replyTo ? input.askerId : null,
    created_at: Date.now(),
  })
  if (error) throw error
}

export async function POST(request: Request) {
  const asker = await bearerUser(request)
  if (!asker) {
    return NextResponse.json({ message: 'Entre na sua conta para mencionar a WorldAI.' }, { status: 401 })
  }
  if (!allowRequest(`worldai-comment:${asker.id}`, 12, 60_000)) {
    return NextResponse.json({ message: 'Calma aí! A WorldAI precisa de um segundo. Tente novamente já.' }, { status: 429 })
  }

  const body = (await request.json().catch(() => null)) as { postId?: unknown; commentId?: unknown; text?: unknown } | null
  const postId = typeof body?.postId === 'string' ? body.postId.trim().slice(0, 120) : ''
  const commentId = typeof body?.commentId === 'string' ? body.commentId.trim().slice(0, 120) : ''
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, MAX_TEXT) : ''
  if (!postId || !text || !mentionsWorldAi(text)) {
    return NextResponse.json({ message: 'Mencione @WorldAI num comentário para pedir uma resposta.' }, { status: 400 })
  }

  const apiKey = geminiApiKey()
  if (!apiKey) {
    return NextResponse.json({ message: 'A WorldAI não está disponível neste momento.' }, { status: 503 })
  }

  const admin = createAdminClient()

  const [{ data: post }, { data: askerProfile }] = await Promise.all([
    admin.from('posts').select('id, uid, caption, type').eq('id', postId).maybeSingle(),
    admin.from('profiles').select('username, name').eq('id', asker.id).maybeSingle(),
  ])
  if (!post) {
    return NextResponse.json({ message: 'A publicação já não está disponível.' }, { status: 404 })
  }

  let anchorId: string | null = null
  if (commentId) {
    const { data: anchor } = await admin
      .from('comments')
      .select('id, post_id, uid')
      .eq('id', commentId)
      .maybeSingle()
    if (!anchor || anchor.post_id !== postId || anchor.uid !== asker.id) {
      return NextResponse.json({ message: 'Não foi possível responder a este comentário.' }, { status: 403 })
    }
    anchorId = commentId
  }

  const { data: author } = await admin.from('profiles').select('username, name').eq('id', post.uid).maybeSingle()
  const authorLabel = author?.username ? `@${author.username}` : author?.name || 'alguém'
  const askerLabel = askerProfile?.username ? `@${askerProfile.username}` : askerProfile?.name || 'Alguém'
  const caption = typeof post.caption === 'string' ? post.caption : ''

  await ensureWorldAiProfile(admin).catch(() => undefined)

  const turns = await loadCommentTurns(admin, postId, asker.id, text)
  const plan = await callGeminiJson({
    apiKey,
    model: MODEL,
    system: commentPrompt(authorLabel, caption, askerLabel),
    turns: turns.length ? turns : [{ role: 'user', content: `${askerLabel}: ${text}` }],
    schema: RESPONSE_SCHEMA,
    maxTokens: 400,
    temperature: 0.9,
  })

  const reply = pickString(plan?.reply, 900)
  if (!reply) {
    const fallback = 'Uf, a minha ligação engasgou-se! 😅 Menciona-me outra vez, vai.'
    try {
      await ensureWorldAiProfile(admin)
      await insertWorldAiComment(admin, { postId, replyTo: anchorId, askerId: asker.id, text: fallback })
      return NextResponse.json({ ok: true, reply: fallback, fallback: true })
    } catch {
      return NextResponse.json({ message: 'A WorldAI não conseguiu responder agora. Tente novamente.' }, { status: 502 })
    }
  }

  try {
    await ensureWorldAiProfile(admin)
    await insertWorldAiComment(admin, { postId, replyTo: anchorId, askerId: asker.id, text: reply })
    return NextResponse.json({ ok: true, reply })
  } catch {
    return NextResponse.json({ message: 'A WorldAI não conseguiu responder agora. Tente novamente.' }, { status: 502 })
  }
}
