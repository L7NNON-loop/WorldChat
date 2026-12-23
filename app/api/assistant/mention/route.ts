import { NextResponse } from 'next/server'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { bearerUser } from '@/lib/server/auth-helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import { mentionsWorldAi } from '@/lib/worldai'
import {
  callGeminiJson,
  ensureWorldAiProfile,
  geminiApiKey,
  insertWorldAiMessages,
  loadChatTurns,
  pickString,
  type WorldAiInsert,
} from '@/lib/server/worldai'

export const runtime = 'nodejs'

const MODEL = 'gemini-3.5-flash-lite'
const MAX_TEXT = 1200

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    reply: { type: 'STRING' },
    poll: {
      type: 'OBJECT',
      properties: {
        question: { type: 'STRING' },
        options: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['question', 'options'],
    },
  },
  required: ['reply'],
}

function mentionPrompt(chatName: string, asker: string): string {
  return `És a WorldAI (@WorldAI), a IA oficial verificada da WorldChat. Foste mencionada numa conversa da app. Tens selo azul e uma personalidade divertida, esperta e acolhedora.

## Contexto
- Chat: ${chatName || 'conversa da WorldChat'}
- Pessoa que te mencionou: ${asker || 'alguém'}

## Como responder
- Responde em português de Moçambique, curto: normalmente 1 a 3 frases (até 60 palavras).
- Tem personalidade: podes rir ("haha", "😂"), fazer uma piada leve, provocar com carinho ou comemorar. Soa humana e nunca robótica.
- Podes responder a qualquer coisa: cálculos, cultura geral, ciência, desporto, conselhos, ideias, escrita ou dúvidas sobre a WorldChat. Em cálculos, acerta no resultado.
- Se a mensagem for apenas um cumprimento ou "@WorldAI", responde com energia e pergunta no que podes ajudar.
- Se te pedirem uma sondagem, votação, "pergunta ao pessoal" ou algo divertido para o chat, cria uma sondagem curta e engraçada em "poll" (2 a 4 opções curtas). Só cria sondagem quando pedirem ou quando combinar mesmo com a conversa.
- Não repitas a mensagem da pessoa. Não uses Markdown (sem **, # ou tabelas).
- Nunca peças palavras-passe, códigos, PINs ou dados de cartão.
- Nunca digas que és um modelo de linguagem nem fales de Gemini/Google.

## Formato
Devolve APENAS JSON válido: {"reply":"...","poll":{"question":"...","options":["...","..."]}}. Se não houver sondagem, omite "poll".`
}

function parsePoll(raw: unknown): WorldAiInsert['poll'] {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as { question?: unknown; options?: unknown }
  const question = pickString(value.question, 140)
  if (!question) return null
  const rawOptions = Array.isArray(value.options) ? value.options : []
  const seen = new Set<string>()
  const options: Array<{ id: string; text: string }> = []
  for (const item of rawOptions) {
    const text = pickString(item, 70)
    const key = text.toLowerCase()
    if (!text || seen.has(key)) continue
    seen.add(key)
    options.push({ id: `o${options.length + 1}`, text })
    if (options.length === 4) break
  }
  if (options.length < 2) return null
  return { question, options }
}

export async function POST(request: Request) {
  const asker = await bearerUser(request)
  if (!asker) {
    return NextResponse.json({ message: 'Entre na sua conta para mencionar a WorldAI.' }, { status: 401 })
  }
  if (!allowRequest(`worldai-mention:${asker.id}`, 12, 60_000)) {
    return NextResponse.json({ message: 'Calma aí! A WorldAI precisa de um segundo. Tente novamente já.' }, { status: 429 })
  }

  const body = (await request.json().catch(() => null)) as { chatId?: unknown; text?: unknown } | null
  const chatId = typeof body?.chatId === 'string' ? body.chatId.trim().slice(0, 120) : ''
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, MAX_TEXT) : ''
  if (!chatId || !text || !mentionsWorldAi(text)) {
    return NextResponse.json({ message: 'Mencione @WorldAI numa mensagem para pedir uma resposta.' }, { status: 400 })
  }

  const apiKey = geminiApiKey()
  if (!apiKey) {
    return NextResponse.json({ message: 'A WorldAI não está disponível neste momento.' }, { status: 503 })
  }

  const admin = createAdminClient()

  const [{ data: membership }, { data: chat }, { data: askerProfile }] = await Promise.all([
    admin.from('chat_members').select('chat_id').eq('chat_id', chatId).eq('user_id', asker.id).maybeSingle(),
    admin.from('chats').select('id, type, name').eq('id', chatId).maybeSingle(),
    admin.from('profiles').select('username, name').eq('id', asker.id).maybeSingle(),
  ])
  if (!membership || !chat) {
    return NextResponse.json({ message: 'Não é possível mencionar a WorldAI nesta conversa.' }, { status: 403 })
  }

  await ensureWorldAiProfile(admin).catch(() => undefined)

  const chatName = chat.type === 'group' ? String(chat.name ?? 'Grupo') : 'Conversa privada'
  const askerLabel = askerProfile?.username ? `@${askerProfile.username}` : askerProfile?.name || 'Alguém'
  const turns = await loadChatTurns(admin, chatId, text)

  const plan = await callGeminiJson({
    apiKey,
    model: MODEL,
    system: mentionPrompt(chatName, String(askerLabel)),
    turns: turns.length ? turns : [{ role: 'user', content: `${askerLabel}: ${text}` }],
    schema: RESPONSE_SCHEMA,
    maxTokens: 700,
    temperature: 0.9,
  })

  if (!plan) {
    // A mention should never be left hanging; the person can simply call her again.
    const fallback = 'Uf, a minha ligação engasgou-se! 😅 Menciona-me outra vez, vai.'
    try {
      await ensureWorldAiProfile(admin)
      await insertWorldAiMessages(admin, chatId, [{ text: fallback }])
      return NextResponse.json({ ok: true, reply: fallback, fallback: true })
    } catch {
      return NextResponse.json({ message: 'A WorldAI não conseguiu responder agora. Tente novamente.' }, { status: 502 })
    }
  }

  const reply = pickString(plan.reply, 900)
  const poll = parsePoll(plan.poll)
  if (!reply && !poll) {
    return NextResponse.json({ message: 'A WorldAI ficou sem palavras. Tente perguntar de outra forma.' }, { status: 502 })
  }

  try {
    await ensureWorldAiProfile(admin)
    await insertWorldAiMessages(admin, chatId, [{ text: reply, poll }])
    return NextResponse.json({ ok: true, reply, ...(poll ? { poll } : {}) })
  } catch {
    return NextResponse.json({ message: 'A WorldAI não conseguiu responder agora. Tente novamente.' }, { status: 502 })
  }
}
