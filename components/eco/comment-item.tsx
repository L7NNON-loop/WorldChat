'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { CornerDownRight, Heart, Reply, Trash2 } from 'lucide-react'
import { toggleCommentLike } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { timeAgo } from '@/lib/constants'
import { decodeStatsToken } from '@/lib/stats-share'
import { useRtdb, useUser } from '@/lib/hooks'
import { isWorldAiUid } from '@/lib/worldai'
import type { Comment, UserProfile } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from './avatar'
import { FollowPill } from './follow-button'
import { StatsShareCard } from './stats-share'

/** Renders plain text with clickable #hashtags and @mentions. */
export function MentionText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\s+)/).map((token, i) => {
        if (token.startsWith('#') && token.length > 1) {
          return (
            <Link key={i} href={`/explorar?q=${encodeURIComponent(token.slice(1))}`} className="font-medium text-primary">
              {token}
            </Link>
          )
        }
        const mention = token.match(/^@([a-z0-9._]{3,24})([^a-z0-9._]*)$/i)
        if (mention) {
          return (
            <span key={i}>
              <Link href={`/u/${mention[1].toLowerCase()}`} className="font-semibold text-primary hover:underline">
                @{mention[1]}
              </Link>
              {mention[2]}
            </span>
          )
        }
        return token
      })}
    </>
  )
}

function CommentLike({ postId, commentId, authorUid }: { postId: string; commentId: string; authorUid: string }) {
  const { user } = useAuth()
  const { data: likes } = useRtdb<Record<string, number>>(`commentLikes/${postId}/${commentId}`)
  const [pending, setPending] = useState<boolean | null>(null)
  const serverLiked = Boolean(user && likes?.[user.uid])
  const baseCount = Object.keys(likes ?? {}).length

  useEffect(() => {
    if (pending === null) return
    if (serverLiked === pending) setPending(null)
  }, [pending, serverLiked])

  useEffect(() => {
    if (pending === null) return
    const timer = setTimeout(() => setPending(null), 6000)
    return () => clearTimeout(timer)
  }, [pending])

  const mine = pending ?? serverLiked
  const count = Math.max(0, baseCount + (pending === null ? 0 : pending === serverLiked ? 0 : pending ? 1 : -1))

  async function toggle() {
    if (!user || pending !== null) return
    const next = !serverLiked
    setPending(next)
    try {
      await toggleCommentLike(postId, commentId, user.uid, serverLiked, authorUid)
    } catch {
      setPending(null)
      toast.error('Não foi possível registar o gosto. Verifique a ligação e tente novamente.')
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending !== null}
      aria-pressed={mine}
      aria-label={mine ? 'Retirar gosto do comentário' : 'Gostar do comentário'}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold transition active:scale-90',
        mine ? 'text-destructive' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      <Heart className={cn('size-3.5', mine && 'animate-reaction-in fill-destructive')} strokeWidth={2} />
      {count > 0 && <span className="tabular-nums">{count}</span>}
    </button>
  )
}

export function CommentRow({
  comment,
  postId,
  canDelete,
  onDelete,
  onReply,
  parentAuthor,
}: {
  comment: Comment
  postId: string
  canDelete: boolean
  onDelete: () => void
  onReply?: (comment: Comment, author: UserProfile | null) => void
  parentAuthor?: UserProfile | null
}) {
  const { user: author } = useUser(comment.uid)
  const { user: repliedTo } = useUser(comment.replyTo ? (comment.replyToUid ?? null) : null)
  const sharedStats = decodeStatsToken(comment.text)
  const href = `/u/${author?.username ?? ''}`

  return (
    <li className="group no-select rounded-2xl border border-border/70 bg-card px-3 py-2.5 shadow-[0_1px_2px_rgba(11,26,26,0.04)] transition hover:border-border">
      <div className="flex gap-2.5">
        <Link href={href} className="shrink-0" aria-label={`Perfil de ${author?.username ?? 'utilizador'}`}>
          <Avatar user={author} size={30} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-x-1.5 gap-y-0.5">
            <Link href={href} className="min-w-0">
              <UserName user={author} className="text-[13px]" />
            </Link>
            {isWorldAiUid(comment.uid) && (
              <span className="rounded-full bg-primary/10 px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-primary">
                IA
              </span>
            )}
            {!parentAuthor && !isWorldAiUid(comment.uid) && <FollowPill target={author} />}
            <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{timeAgo(comment.createdAt)}</span>
            {canDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground opacity-100 transition hover:bg-destructive/10 hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                aria-label="Eliminar comentário"
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </div>
          {comment.replyTo && (repliedTo || parentAuthor) && (
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
              <CornerDownRight className="size-3 shrink-0" aria-hidden />
              A responder a{' '}
              <Link href={`/u/${(repliedTo ?? parentAuthor)?.username ?? ''}`} className="font-semibold text-foreground/80">
                @{(repliedTo ?? parentAuthor)?.username}
              </Link>
            </p>
          )}
          {comment.text && sharedStats && (
            <div className="mt-1.5">
              <StatsShareCard stats={sharedStats} username={author?.username} className="w-full max-w-[270px]" />
            </div>
          )}
          {comment.text && !sharedStats && (
            <p className="mt-0.5 whitespace-pre-line break-words text-[13px] leading-relaxed text-foreground/90">
              <MentionText text={comment.text} />
            </p>
          )}
          {comment.gif && (
            <span className="mt-1.5 block w-fit overflow-hidden rounded-xl border border-border/70 bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={comment.gif}
                alt="GIF enviado neste comentário"
                loading="lazy"
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="size-28 object-cover"
              />
            </span>
          )}
          <div className="mt-1.5 flex items-center gap-0.5">
            <CommentLike postId={postId} commentId={comment.id} authorUid={comment.uid} />
            {onReply && (
              <button
                type="button"
                onClick={() => onReply(comment, author ?? null)}
                className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground transition hover:text-foreground"
                aria-label={`Responder ao comentário de ${author?.username ?? 'utilizador'}`}
              >
                <Reply className="size-3.5" /> Responder
              </button>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}
