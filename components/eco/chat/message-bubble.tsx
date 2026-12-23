'use client'

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, FileText, Mic, Reply } from 'lucide-react'
import { appleEmojiUrl, formatDuration, formatFileSize, REACTIONS } from '@/lib/constants'
import { splitGroupLinks } from '@/lib/group-link'
import { splitPostLinks } from '@/lib/post-link'
import { decodeStatsToken } from '@/lib/stats-share'
import { WORLDAI_NAME, WORLDAI_UID } from '@/lib/worldai'
import type { Message, UserProfile } from '@/lib/types'
import { cn } from '@/lib/utils'
import { AssistantMark } from '../assistant-icon'
import { Avatar, VerifiedBadge } from '../avatar'
import { GroupInviteCard } from '../group-invite'
import { PostPreviewCard } from '../post-preview'
import { StatsShareCard } from '../stats-share'
import { ChatImageViewer } from './image-viewer'

/** A message made only of emojis is shown as a large sticker. */
const stickerPattern = /^[\p{Extended_Pictographic}\uFE0F\u200D\s]+$/u

export function messagePreview(m: Pick<Message, 'text' | 'kind' | 'fileName' | 'poll'>): string {
  const kind = m.kind ?? 'text'
  const text = m.text?.trim()
  if (decodeStatsToken(text)) return 'Estatísticas partilhadas'
  if (kind === 'image') return text || 'Foto'
  if (kind === 'audio') return 'Mensagem de voz'
  if (kind === 'document') return m.fileName ? `Documento · ${m.fileName}` : 'Documento'
  if (kind === 'poll') return `Sondagem · ${m.poll?.question ?? ''}`
  if (kind === 'system') return text || 'Grupo atualizado'
  return text || 'Mensagem'
}

export function PollMessage({
  message,
  votes,
  myUid,
  mine,
  canVote,
  onVote,
}: {
  message: Message
  votes: Record<string, string> | null
  myUid: string
  mine: boolean
  canVote: boolean
  onVote: (optionId: string) => void
}) {
  const poll = message.poll
  if (!poll) return null
  const choices = Object.values(votes ?? {})
  const total = choices.length
  const myVote = votes?.[myUid] ?? null

  return (
    <div className="flex w-64 max-w-full flex-col gap-2">
      <span className={cn('text-[10px] font-bold uppercase tracking-widest', mine ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
        Sondagem
      </span>
      <p className="text-sm font-semibold leading-snug text-balance">{poll.question}</p>
      <div className="flex flex-col gap-1.5" role="group" aria-label={poll.question}>
        {poll.options.map((o) => {
          const count = choices.filter((v) => v === o.id).length
          const pct = total ? Math.round((count / total) * 100) : 0
          const selected = myVote === o.id
          return (
            <button
              key={o.id}
              type="button"
              disabled={!canVote}
              onClick={() => onVote(o.id)}
              aria-pressed={selected}
              className={cn(
                'relative overflow-hidden rounded-xl border px-3 py-2 text-left text-[13px] transition',
                mine ? 'border-primary-foreground/25' : 'border-border',
                selected && (mine ? 'border-primary-foreground' : 'border-foreground'),
                canVote && !selected && (mine ? 'hover:border-primary-foreground/60' : 'hover:border-foreground/50'),
                !canVote && 'cursor-default',
              )}
            >
              {myVote && (
                <span
                  aria-hidden
                  className={cn('absolute inset-y-0 left-0 transition-[width] duration-300', mine ? 'bg-primary-foreground/20' : 'bg-foreground/10')}
                  style={{ width: `${pct}%` }}
                />
              )}
              <span className="relative flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  {selected && <Check className="size-3.5 shrink-0" />}
                  <span className="break-words font-medium">{o.text}</span>
                </span>
                {myVote && <span className="shrink-0 text-xs tabular-nums opacity-80">{pct}%</span>}
              </span>
            </button>
          )
        })}
      </div>
      <span className={cn('text-[11px]', mine ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
        {total === 0 ? 'Ainda sem votos' : total === 1 ? '1 voto' : `${total} votos`}
        {canVote ? (myVote ? ' · Toque para mudar o voto' : ' · Toque para votar') : ''}
      </span>
    </div>
  )
}

type ActionAnchor = { left: number; top: number; above: boolean }

export function MessageBubble({
  message,
  mine,
  author,
  replyAuthor,
  showAuthor,
  tail = true,
  pollVotes,
  myUid,
  canVote,
  onVote,
  onReply,
  onReact,
}: {
  message: Message
  mine: boolean
  author?: UserProfile | null
  replyAuthor?: UserProfile | null
  showAuthor: boolean
  tail?: boolean
  pollVotes?: Record<string, string> | null
  myUid: string
  canVote: boolean
  onVote: (optionId: string) => void
  onReply?: (message: Message) => void
  onReact?: (emojiKey: string | null) => void
}) {
  const kind = message.kind ?? 'text'
  const isMedia = kind === 'image'
  const fromWorldAi = message.uid === WORLDAI_UID
  const sharedStats = decodeStatsToken(message.text)
  const bubbleRef = useRef<HTMLDivElement>(null)
  const pressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pressStart = useRef<{ x: number; y: number } | null>(null)
  const [anchor, setAnchor] = useState<ActionAnchor | null>(null)
  const [imageOpen, setImageOpen] = useState(false)
  const myReaction = message.reactions?.[myUid] ?? null

  useEffect(() => () => clearTimeout(pressTimer.current), [])

  const segments: ({ type: 'text'; value: string } | { type: 'group'; value: string; groupId: string } | { type: 'post'; value: string; postId: string })[] = []
  for (const s of splitGroupLinks(message.text ?? '')) {
    if (s.type === 'group') segments.push(s)
    else segments.push(...splitPostLinks(s.value))
  }
  const linkIds: string[] = []
  const postIds: string[] = []
  for (const s of segments) {
    if (s.type === 'group' && !linkIds.includes(s.groupId)) linkIds.push(s.groupId)
    if (s.type === 'post' && !postIds.includes(s.postId)) postIds.push(s.postId)
  }
  const plainText = sharedStats ? '' : segments.map((s) => (s.type === 'text' ? s.value : '')).join('').trim()
  const stickerOnly = plainText.length > 0 && plainText.length <= 12 && stickerPattern.test(plainText)

  const grouped = new Map<string, { count: number; mine: boolean }>()
  for (const [uid, key] of Object.entries(message.reactions ?? {})) {
    if (!REACTIONS.some((r) => r.key === key)) continue
    const cur = grouped.get(key) ?? { count: 0, mine: false }
    grouped.set(key, { count: cur.count + 1, mine: cur.mine || uid === myUid })
  }

  function openActions() {
    const el = bubbleRef.current
    if (!el || typeof window === 'undefined') return
    const rect = el.getBoundingClientRect()
    const width = Math.min(304, window.innerWidth - 16)
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 8)
    const above = rect.top > 132
    setAnchor({ left, top: above ? rect.top - 104 : rect.bottom + 8, above })
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest('a, button, audio, video, input')) return
    pressStart.current = { x: e.clientX, y: e.clientY }
    clearTimeout(pressTimer.current)
    pressTimer.current = setTimeout(() => {
      pressStart.current = null
      openActions()
    }, 450)
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const start = pressStart.current
    if (!start) return
    if (Math.abs(e.clientX - start.x) > 10 || Math.abs(e.clientY - start.y) > 10) {
      clearTimeout(pressTimer.current)
      pressStart.current = null
    }
  }

  function cancelPress() {
    clearTimeout(pressTimer.current)
    pressStart.current = null
  }

  const replyLabel = message.replyTo
    ? message.replyTo.uid === myUid
      ? mine
        ? 'Você respondeu a si mesmo'
        : 'respondeu a você'
      : mine
        ? `Você respondeu a @${replyAuthor?.username ?? 'membro'}`
        : `respondeu a @${replyAuthor?.username ?? 'membro'}`
    : ''

  return (
    <>
      <div className={cn('flex items-end gap-2', mine ? 'justify-end' : 'justify-start', showAuthor ? 'mt-3' : 'mt-0.5')}>
        {!mine && (
          <span className="flex w-7 shrink-0 items-end justify-center">
            {tail &&
              (fromWorldAi ? (
                <span className="relative">
                  <AssistantMark className="size-7 rounded-full" iconClassName="size-4" />
                  <span className="absolute -bottom-0.5 -right-0.5 flex size-3 items-center justify-center rounded-full bg-background">
                    <VerifiedBadge className="size-3" />
                  </span>
                </span>
              ) : (
                <Avatar user={author} size={28} />
              ))}
          </span>
        )}
        <div className={cn('flex min-w-0 max-w-[82%] flex-col sm:max-w-[70%]', mine ? 'items-end' : 'items-start')}>
          {message.replyTo && (
            <div className={cn('mb-1 flex max-w-full flex-col gap-0.5', mine ? 'items-end' : 'items-start')}>
              <span className="px-1 text-[11px] text-muted-foreground">{replyLabel}</span>
              <div
                className={cn(
                  'max-w-full rounded-2xl px-3 py-1.5 text-[13px] leading-snug',
                  mine ? 'bg-primary/10 text-primary' : 'bg-primary/[0.07] text-primary/90',
                )}
              >
                <span className="line-clamp-2 break-words">
                  {message.replyTo.text ||
                    (message.replyTo.kind === 'image'
                      ? 'Foto'
                      : message.replyTo.kind === 'audio'
                        ? 'Mensagem de voz'
                        : message.replyTo.kind === 'document'
                          ? 'Documento'
                          : 'Mensagem')}
                </span>
              </div>
            </div>
          )}
          <div
            ref={bubbleRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={cancelPress}
            onPointerLeave={cancelPress}
            onPointerCancel={cancelPress}
            onContextMenu={(e) => {
              if ((e.target as HTMLElement).closest('a, button, audio, video')) return
              e.preventDefault()
              openActions()
            }}
            className={cn(
              'flex w-fit max-w-full flex-col gap-1 shadow-sm select-none sm:select-auto',
              isMedia ? 'rounded-[22px] p-1.5' : 'rounded-[22px] px-3.5 py-2',
              mine
                ? 'bubble-mine'
                : fromWorldAi
                  ? 'border border-primary/25 bg-primary/[0.06] text-foreground'
                  : 'bg-muted text-foreground',
              tail && (mine ? 'rounded-br-[7px]' : 'rounded-bl-[7px]'),
            )}
          >
            {!mine && showAuthor && fromWorldAi && (
              <span className="flex items-center gap-1 px-0.5 text-[11px] font-bold text-primary">
                {WORLDAI_NAME}
                <VerifiedBadge className="size-3.5" />
              </span>
            )}
            {!mine && showAuthor && !fromWorldAi && author?.username && (
              <span className="px-0.5 text-[11px] font-bold text-primary">{author.username}</span>
            )}

            {kind === 'image' && message.mediaUrl && (
              <button
                type="button"
                onClick={() => setImageOpen(true)}
                className="block overflow-hidden rounded-[18px] bg-foreground/10"
                aria-label="Ver imagem"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={message.mediaUrl}
                  alt={plainText || 'Imagem enviada na conversa'}
                  className="max-h-64 w-56 max-w-full select-none object-cover"
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                />
              </button>
            )}

            {kind === 'audio' && message.mediaUrl && (
              <div className="flex min-w-52 flex-col gap-1 px-1 pt-1">
                <div className="flex items-center gap-2">
                  <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', mine ? 'bg-primary-foreground/20' : 'bg-background')}>
                    <Mic className="size-4" />
                  </span>
                  <audio controls src={message.mediaUrl} className="h-9 min-w-0 flex-1" preload="metadata" aria-label="Mensagem de voz" />
                </div>
                {Boolean(message.durationMs) && (
                  <span className={cn('px-1 text-[10px]', mine ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
                    Mensagem de voz · {formatDuration(message.durationMs)}
                  </span>
                )}
              </div>
            )}

            {kind === 'document' && message.mediaUrl && (
              <a
                href={message.mediaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 transition',
                  mine ? 'bg-primary-foreground/15 hover:bg-primary-foreground/25' : 'bg-background hover:bg-background/70',
                )}
              >
                <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', mine ? 'bg-primary-foreground/20' : 'bg-muted')}>
                  <FileText className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{message.fileName ?? 'Documento'}</span>
                  <span className={cn('block text-[11px]', mine ? 'text-primary-foreground/75' : 'text-muted-foreground')}>
                    {formatFileSize(message.fileSize) || 'Documento'} · Toque para abrir
                  </span>
                </span>
              </a>
            )}

            {kind === 'poll' && message.poll && (
              <div className="px-1 pb-0.5 pt-1">
                <PollMessage message={message} votes={pollVotes ?? null} myUid={myUid} mine={mine} canVote={canVote} onVote={onVote} />
              </div>
            )}

            {sharedStats && kind !== 'poll' && (
              <div className="py-0.5">
                <StatsShareCard stats={sharedStats} username={author?.username} className="w-[250px]" />
              </div>
            )}

            {plainText && kind !== 'poll' && (
              <p
                className={cn(
                  'whitespace-pre-wrap break-words',
                  stickerOnly ? 'text-[44px] leading-none' : 'text-[14px] leading-relaxed',
                  isMedia && 'px-2',
                )}
              >
                {plainText}
              </p>
            )}

            {linkIds.map((gid) => (
              <GroupInviteCard
                key={gid}
                groupId={gid}
                variant={mine ? 'mine' : 'theirs'}
                className={cn(isMedia && 'mx-1 mb-1', mine ? '' : '')}
              />
            ))}

            {postIds.map((pid) => (
              <PostPreviewCard
                key={pid}
                postId={pid}
                variant={mine ? 'mine' : 'theirs'}
                className={cn(isMedia && 'mx-1 mb-1')}
              />
            ))}
          </div>

          {grouped.size > 0 && (
            <div className={cn('-mt-2 flex flex-wrap items-center gap-1 px-1', mine ? 'justify-end' : 'justify-start')}>
              {[...grouped.entries()].map(([key, info]) => {
                const def = REACTIONS.find((r) => r.key === key)
                if (!def) return null
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onReact?.(info.mine ? null : key)}
                    aria-pressed={info.mine}
                    aria-label={`${def.label}, ${info.count}. Toque para ${info.mine ? 'retirar' : 'reagir'}`}
                    className={cn(
                      'flex items-center gap-0.5 rounded-full border bg-card px-1.5 py-0.5 text-[11px] font-semibold leading-none shadow-sm transition active:scale-95',
                      info.mine ? 'border-primary/50 bg-primary/10' : 'border-border',
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={appleEmojiUrl(def.code)} alt="" className="size-4" aria-hidden />
                    <span className="tabular-nums">{info.count}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {imageOpen && kind === 'image' && message.mediaUrl && (
        <ChatImageViewer
          url={message.mediaUrl}
          alt={plainText || 'Imagem enviada na conversa'}
          author={author}
          caption={plainText}
          mine={mine}
          timeLabel={new Date(message.createdAt).toLocaleString('pt-PT', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
          onClose={() => setImageOpen(false)}
        />
      )}

      {anchor &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[70]" onClick={() => setAnchor(null)} onContextMenu={(e) => e.preventDefault()}>
            <div
              role="dialog"
              aria-label="Ações da mensagem"
              className="absolute flex flex-col gap-1 rounded-2xl border bg-card p-1.5 text-card-foreground shadow-2xl"
              style={{ left: anchor.left, top: anchor.top, width: Math.min(304, typeof window !== 'undefined' ? window.innerWidth - 16 : 304) }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-0.5 px-0.5" role="group" aria-label="Reagir">
                {REACTIONS.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => {
                      onReact?.(myReaction === r.key ? null : r.key)
                      setAnchor(null)
                    }}
                    aria-label={myReaction === r.key ? `Retirar reação ${r.label}` : `Reagir com ${r.label}`}
                    aria-pressed={myReaction === r.key}
                    className={cn(
                      'flex size-10 items-center justify-center rounded-full transition hover:-translate-y-0.5 hover:scale-110 active:scale-95',
                      myReaction === r.key && 'bg-primary/15 ring-2 ring-primary',
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={appleEmojiUrl(r.code)} alt="" className="size-7" aria-hidden />
                  </button>
                ))}
              </div>
              {(onReply || plainText) && (
                <div className="flex items-stretch gap-1 border-t pt-1">
                  {onReply && (
                    <button
                      type="button"
                      onClick={() => {
                        onReply(message)
                        setAnchor(null)
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[13px] font-semibold transition hover:bg-muted"
                    >
                      <Reply className="size-4" aria-hidden /> Responder
                    </button>
                  )}
                  {plainText && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(plainText).catch(() => {})
                        setAnchor(null)
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[13px] font-semibold transition hover:bg-muted"
                    >
                      <Copy className="size-4" aria-hidden /> Copiar
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
