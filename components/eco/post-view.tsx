'use client'

import { useEffect, useRef, useState } from 'react'
import { limitToLast } from '@/lib/query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ArrowLeft, Bookmark, Eye, Heart, ImageOff, Send } from 'lucide-react'
import { deleteComment, recordView } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { goBackOr } from '@/lib/back'
import {
  ELIGIBLE_VIEWS,
  POST_REWARD_MT,
  activeAd,
  appleEmojiUrl,
  formatCount,
  postEarnings,
  postKind,
  safeMediaFilter,
  totalViews,
} from '@/lib/constants'
import { extractGroupLinkIds } from '@/lib/group-link'
import { useList, useRtdb, useUser } from '@/lib/hooks'
import { announceVideoPlayback, onOtherVideoPlayback } from '@/lib/video-playback'
import type { Comment, Post, UserProfile } from '@/lib/types'
import { cn } from '@/lib/utils'
import { BalancePostSurface } from './balance-card'
import { StatsPostSurface } from './stats-card'
import { CommentComposer } from './comment-composer'
import { CommentRow } from './comment-item'
import { GroupInviteCard } from './group-invite'
import { EmptyState, Processing } from './modal'
import { PostActionsSheet, usePressMenu, type PostActionMode } from './post-actions'
import { AdEmblem, Caption, PostHeader, ReactionButton, usePostSocial } from './post-card'
import { TextPostSurface, textSizeClass } from './text-post'

export function PostDetail({ postId }: { postId: string }) {
  const { data: post, loading } = useRtdb<Post>(`posts/${postId}`)
  const router = useRouter()

  if (loading) return <Processing label="A carregar publicação..." />
  if (!post)
    return (
      <EmptyState
        icon={<ImageOff className="size-8" strokeWidth={1.5} />}
        title="Publicação não encontrada"
        text="Esta publicação pode ter sido eliminada pelo autor."
        action={
          <button onClick={() => router.push('/')} className="text-sm font-semibold text-primary">
            Voltar ao início
          </button>
        }
      />
    )
  return <PostDetailInner post={post} />
}

function PostDetailInner({ post }: { post: Post }) {
  const { user, isAdmin } = useAuth()
  const router = useRouter()
  const { user: author } = useUser(post.uid)
  const social = usePostSocial(post)
  const { list } = useList<Comment>(`comments/${post.id}`, [limitToLast(100)])
  const [replyTo, setReplyTo] = useState<{ comment: Comment; author: UserProfile | null } | null>(null)
  const [burst, setBurst] = useState(0)
  const [pressMode, setPressMode] = useState<PostActionMode | null>(null)
  const mediaPress = usePressMenu(() =>
    setPressMode(
      postKind(post) === 'text' || postKind(post) === 'balance' || postKind(post) === 'stats' ? 'caption' : 'image',
    ),
  )
  const captionPress = usePressMenu(() => setPressMode('caption'))
  const articleRef = useRef<HTMLElement>(null)
  const mediaRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  const kind = postKind(post)
  const ad = activeAd(post)
  const comments = [...list].sort((a, b) => a.createdAt - b.createdAt)
  const count = post.commentCount ?? comments.length
  const profileHref = `/u/${author?.username ?? ''}`
  const mediaFilter = safeMediaFilter(post.mediaFilter)

  useEffect(() => {
    if (user) recordView(post.id, user.uid)
  }, [post.id, user])

  useEffect(() => {
    const el = mediaRef.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.35) {
          const video = videoRef.current
          if (video && !video.paused) video.pause()
        }
      },
      { threshold: [0, 0.35] },
    )
    io.observe(el)
    const stop = onOtherVideoPlayback(post.id, () => {
      const video = videoRef.current
      if (video && !video.paused) video.pause()
    })
    return () => {
      io.disconnect()
      stop()
      videoRef.current?.pause()
    }
  }, [post.id])

  function doubleTap() {
    setBurst(Date.now())
    if (!social.mine) social.react('love')
  }

  return (
    <div className="mx-auto w-full max-w-5xl md:px-6 md:py-6">
      <button
        onClick={() => goBackOr(router)}
        className="flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-muted-foreground transition hover:text-foreground md:px-0 md:pb-3 md:pt-0"
      >
        <ArrowLeft className="size-4" /> Voltar
      </button>

      <article ref={articleRef} className="no-select overflow-hidden bg-card md:rounded-3xl md:border md:shadow-sm">
        <div className="grid md:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
          <div
            ref={mediaRef}
            className={cn(
              'relative flex touch-manipulation items-center justify-center overflow-hidden md:max-h-[calc(100dvh-7rem)] md:min-h-[540px]',
              kind === 'balance' || kind === 'stats' ? 'bg-muted p-5 md:bg-card' : 'bg-foreground',
            )}
            onDoubleClick={doubleTap}
            {...mediaPress}
          >
            {kind === 'balance' ? (
              <BalancePostSurface post={post} className="min-h-[240px] w-full max-w-sm" />
            ) : kind === 'stats' ? (
              <StatsPostSurface post={post} className="min-h-[240px] w-full max-w-sm" />
            ) : kind === 'text' ? (
              <TextPostSurface
                post={post}
                className="min-h-[320px] w-full px-7 py-14 md:min-h-[540px]"
                textClassName={textSizeClass(post.textStyle?.size, 'detail')}
                quoteClassName="left-5 top-2 text-8xl"
              />
            ) : kind === 'video' ? (
              <video
                ref={videoRef}
                src={post.mediaUrl}
                className="max-h-[65dvh] w-full bg-black object-contain md:max-h-[calc(100dvh-7rem)]"
                style={mediaFilter ? { filter: mediaFilter } : undefined}
                loop
                controls
                playsInline
                muted
                preload="metadata"
                onPlay={() => announceVideoPlayback(post.id)}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={post.mediaUrl}
                alt={post.caption || `Publicação de ${author?.username ?? ''}`}
                className="max-h-[65dvh] w-full object-contain md:max-h-[calc(100dvh-7rem)]"
                style={mediaFilter ? { filter: mediaFilter } : undefined}
                draggable={false}
              />
            )}
            {burst > 0 && (
              <Heart
                key={burst}
                className="pointer-events-none absolute left-1/2 top-1/2 z-10 size-28 -translate-x-1/2 -translate-y-1/2 animate-pop-heart fill-background text-background drop-shadow-xl"
              />
            )}
            {postEarnings(post) > 0 && (
              <span className="absolute left-3 top-3 z-10 rounded-full bg-reward px-2.5 py-1 text-[11px] font-extrabold text-reward-foreground shadow-md">
                +{postEarnings(post)} MT
              </span>
            )}
          </div>

          <div className="flex min-w-0 flex-col md:max-h-[calc(100dvh-7rem)] md:min-h-[540px]">
            <PostHeader post={post} author={author} musicObserveRef={articleRef} className="px-4 pt-3.5" />

            {ad && (
              <div className="px-4 pt-2.5">
                <AdEmblem sponsor={ad.sponsor} location={ad.location} />
              </div>
            )}

            <div className="flex flex-col gap-2 px-4 pb-3.5 pt-3">
              {kind !== 'text' && post.caption && (
                <p {...captionPress} className="whitespace-pre-line break-words text-[13px] leading-relaxed">
                  <Link href={profileHref} className="mr-1.5 font-semibold">
                    {author?.username}
                  </Link>
                  <Caption text={post.caption} />
                </p>
              )}

              {extractGroupLinkIds(post.caption ?? '').map((gid) => (
                <GroupInviteCard key={gid} groupId={gid} />
              ))}

              <div className="flex items-center gap-3.5 pt-0.5">
                <ReactionButton mine={social.mine} onReact={social.react} />
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(`${location.origin}/p/${post.id}`)
                    toast.success('Link copiado!')
                  }}
                  aria-label="Partilhar"
                  className="flex size-7 items-center justify-center transition active:scale-90"
                >
                  <Send className="size-[22px]" strokeWidth={1.8} />
                </button>
                <span
                  className="ml-auto flex items-center gap-1 text-xs text-muted-foreground"
                  title={`+${POST_REWARD_MT} MT a cada ${ELIGIBLE_VIEWS} visualizações`}
                >
                  <Eye className="size-4" /> {formatCount(totalViews(post))}
                </span>
                <button
                  onClick={social.save}
                  aria-label={social.saved ? 'Remover dos guardados' : 'Guardar'}
                  className="flex size-7 items-center justify-center transition active:scale-90"
                >
                  <Bookmark className={cn('size-[22px]', social.saved && 'fill-foreground')} strokeWidth={1.8} />
                </button>
              </div>

              {social.likeTotal > 0 && (
                <p className="flex items-center gap-1.5 text-[13px] font-semibold">
                  <span className="flex -space-x-1">
                    {social.top.map((r) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={r.key} src={appleEmojiUrl(r.code)} alt={r.label} className="size-4 rounded-full ring-2 ring-background" />
                    ))}
                  </span>
                  {formatCount(social.likeTotal)} {social.likeTotal === 1 ? 'reação' : 'reações'}
                </p>
              )}
            </div>

            <section id="comentarios" className="flex min-h-0 flex-1 flex-col border-t">
              <h2 className="px-4 py-2.5 font-display text-sm font-semibold">
                Comentários {count > 0 && <span className="font-sans font-normal text-muted-foreground">({count})</span>}
              </h2>
              <ul className="flex flex-col gap-2 bg-muted/25 px-3 pb-3 md:min-h-0 md:flex-1 md:overflow-y-auto">
                {comments.length === 0 && (
                  <li className="py-8 text-center text-sm text-muted-foreground">Ainda sem comentários. Seja o primeiro!</li>
                )}
                {comments.map((c) => (
                  <CommentRow
                    key={c.id}
                    comment={c}
                    postId={post.id}
                    canDelete={c.uid === user?.uid || post.uid === user?.uid || isAdmin}
                    onDelete={() => deleteComment(post.id, c.id).catch(() => toast.error('Não foi possível eliminar.'))}
                    onReply={(comment, replyAuthor) => setReplyTo({ comment, author: replyAuthor })}
                  />
                ))}
              </ul>

              <div className="border-t px-4 pb-4 pt-2">
                <CommentComposer postId={post.id} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} />
              </div>
            </section>
          </div>
        </div>

        <PostActionsSheet
          post={post}
          authorUsername={author?.username}
          authorName={author?.name}
          mode={pressMode ?? 'image'}
          open={pressMode !== null}
          onClose={() => setPressMode(null)}
        />
      </article>
    </div>
  )
}
