'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Award,
  BadgeCheck,
  Ban,
  Bookmark,
  Briefcase,
  Camera,
  Check,
  Clapperboard,
  Clock,
  Crown,
  Flame,
  Gem,
  Grid3x3,
  Heart,
  HeartHandshake,
  Images,
  Link2,
  MapPin,
  Megaphone,
  MessageCircle,
  Rocket,
  Settings,
  Share2,
  Sparkles,
  Star,
  Trophy,
  User as UserIcon,
  UserCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { openDM, toggleBlock } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { ACCOUNT_TYPES, MEDALS, VERIFY_PRICE_MT, accountTypeOf, formatCount, formatDate, isVerified, postKind, type MedalId } from '@/lib/constants'
import { groupIdFromLink } from '@/lib/group-link'
import { useCount, usePosts, useRtdb } from '@/lib/hooks'
import { inactivityLabel, isUserOnline, usePresenceNow } from '@/lib/presence'
import type { AdOrder, Post, ProfilePhoto, UserProfile, VerificationOrder } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, VerifiedBadge } from './avatar'
import { useComposer } from './app-shell'
import { useRelationship } from './follow-button'
import { GroupInviteCard } from './group-invite'
import { EmptyState } from './modal'
import { PhotoViewer, type ViewerKind } from './photo-viewer'
import { PostThumb } from './post-thumb'

const MEDAL_ICONS: Record<MedalId, LucideIcon> = {
  ascensao: Rocket,
  viral: Flame,
  estrela: Star,
  embaixador: HeartHandshake,
  ouro: Trophy,
  pioneiro: Gem,
  lenda: Crown,
}

function buildPhotos(
  kind: ProfilePhoto['kind'],
  map: Record<string, Omit<ProfilePhoto, 'id'>> | null,
  current: string | undefined,
  currentAt: number,
): ProfilePhoto[] {
  const list = Object.entries(map ?? {})
    .map(([id, p]) => ({ ...p, id }))
    .filter((p) => p.kind === kind)
    .sort((a, b) => b.createdAt - a.createdAt)
  if (current && !list.some((p) => p.url === current)) {
    list.unshift({ id: `current-${kind}`, url: current, kind, createdAt: currentAt })
  }
  return list
}

export function ProfileView({ profile }: { profile: UserProfile }) {
  const { user } = useAuth()
  const router = useRouter()
  const openComposer = useComposer()
  const { posts } = usePosts()
  const followers = useCount(`followers/${profile.uid}`) + (profile.bonusFollowers ?? 0)
  const following = useCount(`following/${profile.uid}`)
  const friendCount = useCount(`friends/${profile.uid}`)
  const { data: saves } = useRtdb<Record<string, number>>(user?.uid === profile.uid ? `saves/${profile.uid}` : null)
  const { data: photoMap } = useRtdb<Record<string, Omit<ProfilePhoto, 'id'>>>(`profilePhotos/${profile.uid}`)
  const { data: verifyOrders } = useRtdb<Record<string, VerificationOrder>>(user?.uid === profile.uid ? 'verificationOrders' : null)
  const { data: adOrders } = useRtdb<Record<string, AdOrder>>(user?.uid === profile.uid ? 'adOrders' : null)
  const [tab, setTab] = useState<'posts' | 'reels' | 'saved'>('posts')
  const [viewer, setViewer] = useState<{ kind: ViewerKind } | null>(null)
  const now = usePresenceNow()
  const isMe = user?.uid === profile.uid
  const online = !isMe && isUserOnline(profile, now)
  const verified = isVerified(profile)
  const pendingVerification = !verified && Object.values(verifyOrders ?? {}).some((o) => o.uid === profile.uid && o.status === 'pending')
  const pendingAd = Object.values(adOrders ?? {}).some((o) => o.uid === profile.uid && o.status === 'pending')
  const accountType = accountTypeOf(profile)
  const isPersonal = accountType === 'personal'
  const rel = useRelationship(profile)
  const [blockBusy, setBlockBusy] = useState(false)
  const { data: iBlocked } = useRtdb<number>(user && !isMe ? `blocks/${user.uid}/${profile.uid}` : null)
  const { data: blockedMe } = useRtdb<number>(user && !isMe ? `blocks/${profile.uid}/${user.uid}` : null)
  const blocked = Boolean(iBlocked)
  const blockedByOther = Boolean(blockedMe)
  const hiddenByBlock = blocked || blockedByOther

  const avatarPhotos = useMemo(
    () => buildPhotos('avatar', photoMap, profile.avatar, profile.avatarUpdatedAt ?? profile.createdAt),
    [photoMap, profile.avatar, profile.avatarUpdatedAt, profile.createdAt],
  )
  const coverPhotos = useMemo(
    () => buildPhotos('cover', photoMap, profile.cover, profile.coverUpdatedAt ?? profile.createdAt),
    [photoMap, profile.cover, profile.coverUpdatedAt, profile.createdAt],
  )

  const mine = posts.filter((p) => p.uid === profile.uid)
  const shown =
    tab === 'posts' ? mine : tab === 'reels' ? mine.filter((p) => postKind(p) === 'video') : posts.filter((p) => saves?.[p.id])
  const medals = Object.keys(profile.medals ?? {}).filter((m) => profile.medals?.[m] && MEDALS[m as MedalId]) as MedalId[]

  async function message() {
    if (!user) return
    try {
      const id = await openDM(user.uid, profile.uid)
      router.push(`/mensagens/${id}`)
    } catch (err) {
      toast.error((err as Error)?.message || 'Não foi possível abrir a conversa.')
    }
  }

  async function toggleBlockProfile() {
    if (!user || isMe || blockBusy) return
    setBlockBusy(true)
    try {
      await toggleBlock(user.uid, profile.uid, !blocked)
      toast.success(blocked ? `@${profile.username} foi desbloqueado.` : `@${profile.username} foi bloqueado.`)
    } catch {
      toast.error('Não foi possível atualizar o bloqueio.')
    } finally {
      setBlockBusy(false)
    }
  }

  const actionLabel = isPersonal
    ? rel.state === 'friend'
      ? 'Amigos'
      : rel.state === 'incoming'
        ? 'Aceitar pedido'
        : rel.state === 'outgoing'
          ? 'Pedido enviado'
          : 'Adicionar amigo'
    : rel.state === 'following'
      ? 'A seguir'
      : 'Seguir'
  const actionSolid = isPersonal
    ? rel.state === 'none' || rel.state === 'incoming'
    : rel.state !== 'following'
  const ActionIcon = isPersonal
    ? rel.state === 'friend'
      ? UserCheck
      : rel.state === 'outgoing'
        ? Clock
        : rel.state === 'incoming'
          ? Check
          : UserPlus
    : Check

  return (
    <div className="mx-auto max-w-4xl pb-10">
      <div className="relative h-40 overflow-hidden bg-muted md:mx-6 md:mt-6 md:h-60 md:rounded-3xl">
        {profile.cover ? (
          <button
            type="button"
            onClick={() => setViewer({ kind: 'cover' })}
            className="group relative block size-full text-left"
            aria-label={`Ver fotos de capa de ${profile.username}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={profile.cover} alt="" className="size-full object-cover transition duration-500 group-hover:scale-[1.02]" />
            <span className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-foreground/60 px-3 py-1.5 text-xs font-semibold text-background backdrop-blur">
              <Images className="size-3.5" /> {coverPhotos.length > 1 ? `${coverPhotos.length} capas` : 'Ver capa'}
            </span>
          </button>
        ) : (
          <div className="post-text-surface size-full opacity-95" />
        )}
      </div>

      <header className="px-4 md:px-10">
        <div className="-mt-11 flex flex-wrap items-end justify-between gap-3 md:-mt-12">
          <button
            type="button"
            onClick={() => setViewer({ kind: 'avatar' })}
            className="relative shrink-0 rounded-full bg-background p-1 shadow-sm ring-1 ring-border/70 transition active:scale-95"
            aria-label={`Ver fotos de perfil de ${profile.username}`}
          >
            <Avatar user={profile} size={88} online={online} />
            {avatarPhotos.length > 1 && (
              <span className="absolute bottom-3 right-2 flex items-center gap-1 rounded-full bg-foreground/80 px-2 py-0.5 text-[10px] font-bold text-background backdrop-blur">
                <Images className="size-3" /> {avatarPhotos.length}
              </span>
            )}
          </button>
          <div className="flex flex-wrap items-center gap-2 pb-1">
            {isMe ? (
              <>
                <Link
                  href="/definicoes"
                  aria-label="Definições"
                  title="Definições"
                  className="flex size-10 items-center justify-center rounded-full bg-foreground text-background shadow-sm transition hover:bg-foreground/90 active:scale-95"
                >
                  <Settings className="size-[18px]" />
                </Link>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(`${location.origin}/r/${profile.uid}`)
                    toast.success('Link de convite copiado!')
                  }}
                  className="flex size-10 items-center justify-center rounded-full bg-muted transition hover:bg-muted/70"
                  aria-label="Partilhar link de convite"
                >
                  <Share2 className="size-4" />
                </button>
              </>
            ) : (
              <>
                {!hiddenByBlock && (
                  <button
                    onClick={rel.toggle}
                    disabled={rel.busy}
                    className={cn(
                      'flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition disabled:opacity-60',
                      actionSolid ? 'bg-foreground text-background hover:bg-foreground/90' : 'bg-muted hover:bg-muted/70',
                    )}
                  >
                    <ActionIcon className="size-3.5" /> {actionLabel}
                  </button>
                )}
                {!hiddenByBlock && (
                  <button
                    onClick={message}
                    className="flex h-9 items-center gap-1.5 rounded-full bg-muted px-4 text-[13px] font-semibold transition hover:bg-muted/70"
                  >
                    <MessageCircle className="size-3.5" /> Mensagem
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleBlockProfile}
                  disabled={blockBusy}
                  aria-pressed={blocked}
                  className={cn(
                    'flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition disabled:opacity-60',
                    blocked
                      ? 'bg-destructive/10 text-destructive hover:bg-destructive/15'
                      : 'bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <Ban className="size-3.5" /> {blocked ? 'Desbloquear' : 'Bloquear'}
                </button>
              </>
            )}
          </div>
        </div>

        {!isMe && hiddenByBlock && (
          <div
            role="status"
            className="mt-3 flex items-start gap-3 rounded-2xl border border-destructive/25 bg-destructive/[0.05] p-3.5"
          >
            <Ban className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {blocked ? `Bloqueou @${profile.username}` : `@${profile.username} bloqueou-o`}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {blocked
                  ? 'As publicações e mensagens desta conta ficam ocultas até a desbloquear.'
                  : 'Não pode ver as publicações nem enviar mensagens a esta conta.'}
              </p>
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2">
          <span className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-primary">
            {isMe ? 'O seu perfil' : 'Perfil'}
          </span>
          <h1 className="flex flex-wrap items-center gap-2 font-display text-2xl font-bold leading-none">
            <span className="break-all">{profile.username}</span>
            {verified && <VerifiedBadge className="size-5" />}
          </h1>
          {isMe && (pendingVerification || pendingAd) && (
            <div className="flex flex-wrap gap-2">
              {pendingVerification && (
                <Link
                  href="/verificado"
                  className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-xs font-semibold text-warning transition hover:bg-warning/15"
                >
                  <Clock className="size-3.5" aria-hidden /> Verificação em análise
                </Link>
              )}
              {pendingAd && (
                <Link
                  href="/anuncios"
                  className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-xs font-semibold text-warning transition hover:bg-warning/15"
                >
                  <Megaphone className="size-3.5" aria-hidden /> Anúncio em análise
                </Link>
              )}
            </div>
          )}
          <p className="text-[15px] font-medium leading-snug text-foreground/90">{profile.name}</p>
          {!isMe && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <span
                className={cn('size-2 rounded-full', online ? 'bg-online' : 'bg-muted-foreground/40')}
                aria-hidden
              />
              {inactivityLabel(profile, now)}
            </p>
          )}

          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            {profile.category && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/[0.07] px-3 py-1.5 text-xs font-semibold leading-none text-primary">
                <Sparkles className="size-3.5" aria-hidden /> {profile.category}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/60 px-3 py-1.5 text-xs font-medium leading-none text-muted-foreground">
              {isPersonal ? <UserIcon className="size-3.5" aria-hidden /> : <Briefcase className="size-3.5" aria-hidden />}
              {ACCOUNT_TYPES[accountType].label}
            </span>
          </div>

          {profile.bio && (
            <p className="mt-1 whitespace-pre-line text-pretty text-sm leading-relaxed text-foreground/90">
              {profile.bio}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-muted-foreground">
            {(profile.city || profile.country) && (
              <span className="flex items-center gap-1">
                <MapPin className="size-3.5" />
                {[profile.city, profile.country].filter(Boolean).join(', ')}
              </span>
            )}
            {profile.links
              ?.filter(Boolean)
              .filter((l) => !groupIdFromLink(l))
              .map((l) => (
                <a
                  key={l}
                  href={l.startsWith('http') ? l : `https://${l}`}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="flex items-center gap-1 font-medium text-primary"
                >
                  <Link2 className="size-3.5" /> {l.replace(/^https?:\/\//, '')}
                </a>
              ))}
          </div>
          {(profile.links ?? [])
            .map((l) => groupIdFromLink(l ?? ''))
            .filter((gid): gid is string => Boolean(gid))
            .map((gid) => (
              <GroupInviteCard key={gid} groupId={gid} full />
            ))}
          {profile.avatar && (
            <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <Images className="size-3.5 shrink-0" aria-hidden />
              Foto atualizada em {formatDate(profile.avatarUpdatedAt ?? profile.createdAt)}
              {avatarPhotos.length > 1 ? ` · ${avatarPhotos.length} fotos guardadas` : ''}
            </p>
          )}
        </div>

        <div className={cn('mt-5 grid gap-2.5', medals.length > 0 && 'md:grid-cols-2')}>
          <dl
            className={cn(
              'grid overflow-hidden rounded-2xl border bg-card',
              isPersonal ? 'grid-cols-2' : 'grid-cols-3',
              medals.length === 0 && 'md:max-w-sm',
            )}
          >
            <div className="flex flex-col-reverse items-center justify-center gap-1 px-3 py-3.5">
              <dt className="text-[11px] font-medium text-muted-foreground">Publicações</dt>
              <dd className="font-display text-lg font-bold leading-none">{mine.length}</dd>
            </div>
            <div className="flex flex-col-reverse items-center justify-center gap-1 border-l px-3 py-3.5">
              <dt className="text-[11px] font-medium text-muted-foreground">{isPersonal ? 'Amigos' : 'Seguidores'}</dt>
              <dd className="font-display text-lg font-bold leading-none">
                {formatCount(isPersonal ? friendCount : followers)}
              </dd>
            </div>
            {!isPersonal && (
              <div className="flex flex-col-reverse items-center justify-center gap-1 border-l px-3 py-3.5">
                <dt className="text-[11px] font-medium text-muted-foreground">A seguir</dt>
                <dd className="font-display text-lg font-bold leading-none">{formatCount(following)}</dd>
              </div>
            )}
          </dl>

          {medals.length > 0 && (
            <section aria-labelledby="profile-emblemas" className="rounded-2xl border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 id="profile-emblemas" className="flex items-center gap-2 text-[13px] font-bold">
                  <span className="flex size-6 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Award className="size-3.5" aria-hidden />
                  </span>
                  Emblemas
                </h2>
                <span className="text-[11px] font-medium text-muted-foreground">
                  {medals.length} de {Object.keys(MEDALS).length}
                </span>
              </div>
              <ul className="mt-3 flex flex-wrap gap-2">
                {medals.map((m) => {
                  const Icon = MEDAL_ICONS[m] ?? Award
                  return (
                    <li
                      key={m}
                      title={MEDALS[m].description}
                      aria-label={`${MEDALS[m].label}: ${MEDALS[m].description}`}
                      className="inline-flex items-center gap-2 rounded-full border bg-background/60 py-1 pl-1 pr-3"
                    >
                      <span
                        className={cn('flex size-6 shrink-0 items-center justify-center rounded-full', MEDALS[m].tone)}
                        aria-hidden
                      >
                        <Icon className="size-3.5" />
                      </span>
                      <span className="text-xs font-semibold leading-none" aria-hidden>
                        {MEDALS[m].label}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>

        {isMe && !verified && (
          <Link
            href="/verificado"
            className="mt-2.5 flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent/[0.06] p-3 transition hover:bg-accent/10"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <BadgeCheck className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold leading-tight">Torne a sua conta verificada</span>
              <span className="mt-0.5 block text-[11.5px] leading-tight text-muted-foreground">
                Receba o selo de verificação no seu perfil.
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-foreground px-3 py-1.5 text-[11.5px] font-bold text-background">
              {VERIFY_PRICE_MT} MT
            </span>
          </Link>
        )}

        {isMe && (
          <nav aria-label="Atalhos do perfil" className="mt-2.5 grid grid-cols-3 gap-2.5">
            {(
              [
                { href: '/amigos', icon: Users, label: 'Amigos' },
                { href: '/anuncios', icon: Megaphone, label: 'Anúncios' },
                { href: '/verificado', icon: BadgeCheck, label: 'Verificação' },
              ] as const
            ).map(({ href, icon: Icon, label }) => (
              <Link
                key={href}
                href={href}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border bg-card px-2 py-3 text-center transition hover:border-primary/30 hover:bg-muted/50"
              >
                <span className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="max-w-full truncate text-[11.5px] font-semibold leading-tight">{label}</span>
              </Link>
            ))}
          </nav>
        )}
      </header>

      <div className="mt-6 px-4 md:px-10">
        <div className="flex gap-1 rounded-full border bg-muted/60 p-1" role="tablist" aria-label="Conteúdo do perfil">
          {(
            [
              ['posts', 'Publicações', Grid3x3],
              ['reels', 'Reels', Clapperboard],
              ...(isMe ? ([['saved', 'Guardados', Bookmark]] as const) : []),
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn(
                'flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-xs font-semibold transition',
                tab === k
                  ? 'bg-card text-foreground shadow-sm ring-1 ring-border/70'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={<Camera className="size-8" strokeWidth={1.5} />}
          title={
            !isMe && hiddenByBlock && tab !== 'saved'
              ? 'Publicações indisponíveis'
              : tab === 'saved'
                ? 'Nada guardado'
                : 'Ainda sem publicações'
          }
          text={
            !isMe && hiddenByBlock && tab !== 'saved'
              ? blocked
                ? 'Desbloqueie esta conta para voltar a ver as publicações.'
                : 'Não pode ver as publicações desta conta.'
              : tab === 'saved'
                ? undefined
                : 'Fotos, vídeos e textos que publicar aparecem aqui.'
          }
          action={
            isMe && tab !== 'saved' ? (
              <button onClick={() => openComposer('post')} className="rounded-full bg-foreground px-5 py-2.5 text-sm font-semibold text-background transition hover:bg-foreground/90">
                Criar a primeira publicação
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-1 px-4 pb-2 md:gap-1.5 md:px-10">
          {shown.map((p) => (
            <Link
              key={p.id}
              href={`/p/${p.id}`}
              className={cn(
                'group relative overflow-hidden rounded-lg bg-muted',
                tab === 'reels' ? 'aspect-[9/16]' : 'aspect-square',
              )}
              aria-label={p.caption ? `Abrir publicação: ${p.caption.slice(0, 60)}` : 'Abrir publicação'}
            >
              <PostThumb post={p} />
              <span className="absolute inset-0 flex items-center justify-center gap-4 bg-foreground/40 text-sm font-bold text-background opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                <span className="flex items-center gap-1">
                  <Heart className="size-4 fill-background" />
                  {formatCount(p.likeCount ?? 0)}
                </span>
                <span className="flex items-center gap-1">
                  <MessageCircle className="size-4 fill-background" />
                  {formatCount(p.commentCount ?? 0)}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}

      {viewer?.kind === 'avatar' && avatarPhotos.length > 0 && (
        <PhotoViewer user={profile} photos={avatarPhotos} kind="avatar" onClose={() => setViewer(null)} />
      )}
      {viewer?.kind === 'cover' && coverPhotos.length > 0 && (
        <PhotoViewer user={profile} photos={coverPhotos} kind="cover" onClose={() => setViewer(null)} />
      )}
    </div>
  )
}
