'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  ArrowDownToLine,
  BadgeCheck,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Eye,
  Gift,
  Heart,
  Link2,
  Lock,
  Megaphone,
  MessageCircle,
  Nfc,
  Share2,
  Smartphone,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react'
import { requestCreatorMonetization, requestWithdrawal, validateWithdrawal } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import {
  CREATOR_GOALS,
  ELIGIBLE_VIEWS,
  MEDALS,
  MIN_WITHDRAW_MT,
  POST_REWARD_MT,
  REFERRAL_BONUS_MT,
  WATCH_REWARD_MT,
  computeMedals,
  formatCount,
  formatMT,
  isEligible,
  postEarnings,
  postKind,
  rewardProgress,
  timeAgo,
  totalViews,
  viewsToNextReward,
  type MedalId,
} from '@/lib/constants'
import { useAllUsers, useCount, useRtdb, useWalletBalance } from '@/lib/hooks'
import type { Commission, CreatorRequest, Spend, Withdrawal } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from './avatar'
import { EmptyState, Modal, Processing, Spinner } from './modal'
import { PostThumb } from './post-thumb'
import { PublishStatsModal } from './publish-stats-modal'
import { StatsShareModal } from './stats-share'

type Tab = 'resumo' | 'estatisticas' | 'programa' | 'historico'

const TABS: { id: Tab; label: string }[] = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'estatisticas', label: 'Estatísticas' },
  { id: 'programa', label: 'Programa' },
  { id: 'historico', label: 'Histórico' },
]

type SavedMethod = { method: 'mpesa' | 'emola'; name: string; phone: string }

export function WalletView() {
  const { user, profile } = useAuth()
  const balance = useWalletBalance(user?.uid)
  const { users } = useAllUsers()
  const followers = useCount(user ? `followers/${user.uid}` : null) + (profile?.bonusFollowers ?? 0)
  const { data: savedMethod } = useRtdb<SavedMethod>(user ? `payoutMethods/${user.uid}` : null)
  const { data: referrals } = useRtdb<Record<string, number>>(user ? `referrals/${user.uid}` : null)
  const { data: commissionMap } = useRtdb<Record<string, Commission>>(user ? `commissions/${user.uid}` : null)
  const clicks = useCount(user ? `referralClicks/${user.uid}` : null)
  const { data: creatorRequest } = useRtdb<CreatorRequest>(user ? `creatorRequests/${user.uid}` : null)
  const [tab, setTab] = useState<Tab>('resumo')
  const [open, setOpen] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [shareStatsOpen, setShareStatsOpen] = useState(false)
  const [link, setLink] = useState('')
  const [requesting, setRequesting] = useState(false)

  useEffect(() => {
    if (user) setLink(`${window.location.origin}/r/${user.uid}`)
  }, [user])

  const totalViewsAll = useMemo(() => balance.mine.reduce((sum, p) => sum + totalViews(p), 0), [balance.mine])
  const totalLikes = useMemo(() => balance.mine.reduce((sum, p) => sum + (p.likeCount ?? 0), 0), [balance.mine])
  const totalComments = useMemo(() => balance.mine.reduce((sum, p) => sum + (p.commentCount ?? 0), 0), [balance.mine])
  const best = useMemo(() => [...balance.mine].sort((a, b) => totalViews(b) - totalViews(a))[0], [balance.mine])
  const eligibleCount = balance.mine.filter(isEligible).length
  const referralUids = Object.keys(referrals ?? {})
  const medals = useMemo(
    () =>
      profile
        ? computeMedals({ user: profile, posts: balance.mine, followers, invites: referralUids.length })
        : [],
    [profile, balance.mine, followers, referralUids.length],
  )

  if (!user || !profile) return null

  const holderName = (savedMethod?.name || profile.name || profile.username || 'Titular WorldChat').trim()
  const stats = { followers, posts: balance.mine.length, views: totalViewsAll }
  const goalValue = (key: (typeof CREATOR_GOALS)[number]['key']) => stats[key]
  const goalsMet = CREATOR_GOALS.every((g) => goalValue(g.key) >= g.target)

  async function requestCreator() {
    if (!user || requesting) return
    setRequesting(true)
    try {
      await requestCreatorMonetization(user.uid, stats)
      toast.success('Pedido de monetização enviado! A equipa vai analisar o seu perfil.')
    } catch {
      toast.error('Não foi possível enviar o pedido.')
    } finally {
      setRequesting(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard?.writeText(link)
      toast.success('Link de convite copiado!')
    } catch {
      toast.error('Não foi possível copiar. Selecione o link manualmente.')
    }
  }

  async function shareLink() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'WorldChat',
          text: `Junte-se à WorldChat e ganhe ${REFERRAL_BONUS_MT} MT de bónus com o meu convite.`,
          url: link,
        })
        return
      } catch {
        return
      }
    }
    copyLink()
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold">Carteira</h1>
          <p className="text-xs leading-relaxed text-muted-foreground">Ganhe com conteúdo, convites e promoções da WorldChat.</p>
        </div>
        {creatorRequest?.status === 'approved' && (
          <span className="flex shrink-0 items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
            <BadgeCheck className="size-3.5" /> Criador aprovado
          </span>
        )}
      </div>

      <section className="on-stage relative overflow-hidden rounded-[28px] text-background shadow-xl shadow-primary/20">
        <div aria-hidden className="absolute inset-0 post-text-surface" />
        <div className="relative flex flex-col gap-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-70">Saldo disponível</p>
              <p className="mt-1 font-display text-3xl font-bold leading-tight tracking-tight text-balance">
                {formatMT(balance.available)}
              </p>
            </div>
            <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-background/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur">
              <span className="size-1.5 rounded-full bg-background" aria-hidden />
              {savedMethod ? (savedMethod.method === 'mpesa' ? 'M-Pesa' : 'e-Mola') : 'Sem método'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex h-7 w-10 items-center justify-center rounded-md bg-background/20 ring-1 ring-background/30"
            >
              <span className="h-3.5 w-5 rounded-[3px] border border-background/50" />
            </span>
            <Nfc className="size-5 opacity-70" strokeWidth={1.6} aria-hidden />
            <p className="ml-auto font-mono text-sm font-semibold tracking-[0.16em] sm:text-base">
              {savedMethod ? maskPayoutNumber(savedMethod.phone) : '••• ••• •••'}
            </p>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] opacity-60">Titular</p>
              <p className="mt-0.5 truncate text-sm font-bold uppercase tracking-wide">{holderName}</p>
            </div>
            <span className="shrink-0 font-display text-sm font-extrabold tracking-tight">WorldChat</span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setOpen(true)}
          className="flex h-11 items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground shadow-lg shadow-primary/20 transition hover:bg-primary/90 active:scale-[0.99]"
        >
          <ArrowDownToLine className="size-4" /> Sacar dinheiro
        </button>
        <button
          onClick={() => setOpen(true)}
          className="flex h-11 items-center justify-center gap-2 rounded-full border text-sm font-semibold transition hover:bg-muted active:scale-[0.99]"
        >
          <CreditCard className="size-4" /> {savedMethod ? 'Alterar método' : 'Configurar método'}
        </button>
        <Link
          href="/criar?tipo=saldo"
          className="col-span-2 flex h-11 items-center justify-center gap-2 rounded-full border bg-card text-sm font-semibold transition hover:bg-muted active:scale-[0.99]"
        >
          <Wallet className="size-4 text-primary" /> Publicar saldo no feed
        </Link>
      </div>

      <section className="grid grid-cols-3 gap-2">
        <Stat label="Total ganho" value={formatMT(balance.earned)} />
        <Stat label="Em processamento" value={formatMT(balance.pending)} />
        <Stat label="Ganho com convites" value={formatMT(balance.commissionTotal)} />
      </section>
      <p className="-mt-1 text-[11px] leading-relaxed text-muted-foreground">
        Conteúdo {formatMT(balance.postEarned)} · Reels {formatMT(balance.watchEarned)} · Gastos {formatMT(balance.spent)}
      </p>

      <div className="no-scrollbar flex gap-2 overflow-x-auto" role="tablist" aria-label="Secções da carteira">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
              tab === t.id ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'resumo' && (
        <>
          <section className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
            <Stat label="Publicações" value={String(balance.mine.length)} />
            <Stat label="Elegíveis" value={String(eligibleCount)} />
            <Stat label={`A cada ${ELIGIBLE_VIEWS} vistas`} value={`${POST_REWARD_MT} MT`} />
            <Stat label="Total gasto" value={formatMT(balance.spent)} />
          </section>

          <section className="flex flex-col gap-3 rounded-3xl border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-sm font-bold">
                <span className="flex size-8 items-center justify-center rounded-xl bg-reward text-reward-foreground">
                  <Coins className="size-4" aria-hidden />
                </span>
                Como ganhar MT
              </h2>
              <span className="rounded-full bg-reward px-2.5 py-1 text-[11px] font-extrabold text-reward-foreground">
                Reels {formatMT(balance.watchEarned)}
              </span>
            </div>
            <ul className="flex flex-col gap-2.5 text-[12.5px] leading-relaxed">
              <li className="flex gap-2.5">
                <span className="mt-0.5 shrink-0 self-start rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-bold text-primary">
                  +{POST_REWARD_MT} MT
                </span>
                <span className="text-muted-foreground">
                  Por cada {ELIGIBLE_VIEWS} visualizações numa publicação sua. Aos {ELIGIBLE_VIEWS} vistas ganha{' '}
                  {POST_REWARD_MT} MT, aos {ELIGIBLE_VIEWS * 2} ganha mais {POST_REWARD_MT} MT, e assim por diante.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="mt-0.5 shrink-0 self-start rounded-md bg-reward px-1.5 py-0.5 text-[11px] font-extrabold text-reward-foreground">
                  +{WATCH_REWARD_MT} MT
                </span>
                <span className="text-muted-foreground">
                  Por cada reel de outro criador que assiste até ao fim. Os seus próprios reels não contam e cada reel paga
                  uma vez por dia.
                </span>
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold">
              <Trophy className="size-5 text-accent" /> Melhor publicação
            </h2>
            {best ? (
              <div className="flex gap-4 rounded-2xl border p-3">
                <Link href={`/p/${best.id}`} className="relative size-28 shrink-0 overflow-hidden rounded-xl bg-muted">
                  <PostThumb post={best} />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col justify-between py-1">
                  <p className="line-clamp-2 text-sm leading-relaxed">
                    {postKind(best) === 'text' ? 'Publicação de texto' : best.caption || 'Sem legenda'}
                  </p>
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Eye className="size-4" /> {formatCount(totalViews(best))} visualizações
                  </div>
                  <div>
                    {postEarnings(best) > 0 && (
                      <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-bold text-primary">
                        Rendeu {formatMT(postEarnings(best))}
                      </span>
                    )}
                    <div className="mt-1.5 flex flex-col gap-1">
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${rewardProgress(totalViews(best))}%` }}
                        />
                      </div>
                      <span className="text-xs text-muted-foreground">
                        Faltam {viewsToNextReward(totalViews(best))} visualizações para +{POST_REWARD_MT} MT
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                Publique conteúdo. Cada bloco de {ELIGIBLE_VIEWS} visualizações numa publicação rende {POST_REWARD_MT} MT.
              </p>
            )}
          </section>

          <section className="flex flex-col gap-4 rounded-3xl border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-semibold">
                  <Sparkles className="size-5 text-primary" /> Monetização de criador
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Cumpra os requisitos para pedir acesso ao fundo de criadores e receber bónus mensais.
                </p>
              </div>
              {creatorRequest && (
                <span
                  className={cn(
                    'rounded-full px-3 py-1 text-[11px] font-bold',
                    creatorRequest.status === 'pending'
                      ? 'bg-warning/15 text-warning'
                      : creatorRequest.status === 'approved'
                        ? 'bg-primary/10 text-primary'
                        : 'bg-destructive/10 text-destructive',
                  )}
                >
                  {creatorRequest.status === 'pending'
                    ? 'Pedido em análise'
                    : creatorRequest.status === 'approved'
                      ? 'Pedido aprovado'
                      : 'Pedido recusado'}
                </span>
              )}
            </div>

            <ul className="flex flex-col gap-3">
              {CREATOR_GOALS.map((g) => {
                const value = goalValue(g.key)
                const pct = Math.min(100, Math.round((value / g.target) * 100))
                const done = value >= g.target
                return (
                  <li key={g.key} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-1.5 font-medium">
                        <span
                          className={cn(
                            'flex size-4 items-center justify-center rounded-full border',
                            done ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                          )}
                          aria-hidden
                        >
                          {done && <Check className="size-3" strokeWidth={3} />}
                        </span>
                        {g.label}
                      </span>
                      <span className={cn('text-xs font-semibold tabular-nums', done ? 'text-primary' : 'text-muted-foreground')}>
                        {formatCount(value)} / {formatCount(g.target)}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className={cn('h-full rounded-full transition-all', done ? 'bg-primary' : 'bg-accent')} style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                )
              })}
            </ul>

            {(!creatorRequest || creatorRequest.status === 'rejected') && (
              <button
                onClick={requestCreator}
                disabled={!goalsMet || requesting}
                className="h-11 rounded-full bg-foreground text-sm font-semibold text-background transition hover:bg-foreground/90 disabled:opacity-40"
              >
                {requesting
                  ? 'A enviar pedido...'
                  : goalsMet
                    ? 'Pedir monetização de criador'
                    : 'Cumpra todos os requisitos para pedir'}
              </button>
            )}

            {medals.length > 0 && (
              <div className="flex flex-col gap-2 border-t pt-4">
                <h3 className="text-sm font-semibold">As suas medalhas de criador</h3>
                <ul className="flex flex-wrap gap-2">
                  {medals.map((m: MedalId) => (
                    <li key={m} className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-bold', MEDALS[m].tone)} title={MEDALS[m].description}>
                      {MEDALS[m].label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </>
      )}

      {tab === 'estatisticas' && (
        <>
          <section className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold">As suas estatísticas</h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShareStatsOpen(true)}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3.5 text-xs font-semibold transition hover:border-primary/40 hover:text-primary"
              >
                <Share2 className="size-3.5" aria-hidden /> Partilhar
              </button>
              <button
                type="button"
                onClick={() => setStatsOpen(true)}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
              >
                <TrendingUp className="size-4" aria-hidden /> Publicar estatísticas
              </button>
            </div>
          </section>
          <section className="grid grid-cols-3 gap-3 text-center">
            <Stat label="Visualizações" value={formatCount(totalViewsAll)} />
            <Stat label="Reações" value={formatCount(totalLikes)} />
            <Stat label="Comentários" value={formatCount(totalComments)} />
          </section>

          {balance.mine.length === 0 ? (
            <EmptyState
              icon={<TrendingUp className="size-8" strokeWidth={1.5} />}
              title="Sem estatísticas ainda"
              text="Publique conteúdo para acompanhar visualizações, reações, comentários e ganhos por publicação."
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {balance.mine.map((p) => {
                const views = totalViews(p)
                const pct = rewardProgress(views)
                return (
                  <li key={p.id} className="flex gap-3 rounded-2xl border p-3">
                    <Link href={`/p/${p.id}`} className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-muted">
                      <PostThumb post={p} />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <p className="line-clamp-1 text-sm font-medium">
                        {postKind(p) === 'text' ? p.caption || 'Publicação de texto' : p.caption || 'Sem legenda'}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Eye className="size-3.5" /> {formatCount(views)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Heart className="size-3.5" /> {formatCount(p.likeCount ?? 0)}
                        </span>
                        <span className="flex items-center gap-1">
                          <MessageCircle className="size-3.5" /> {formatCount(p.commentCount ?? 0)}
                        </span>
                        <span>{timeAgo(p.createdAt)}</span>
                      </div>
                      {postEarnings(p) > 0 && (
                        <span className="w-fit rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                          Rendeu {formatMT(postEarnings(p))}
                        </span>
                      )}
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {viewsToNextReward(views)} vistas para +{POST_REWARD_MT} MT
                        </span>
                      </div>
                      <Link href={`/anuncios?post=${p.id}`} className="flex w-fit items-center gap-1 text-xs font-semibold text-accent hover:underline">
                        <Megaphone className="size-3.5" /> Turbinar publicação
                      </Link>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {tab === 'programa' && (
        <>
          <section className="flex flex-col gap-4 rounded-3xl border bg-card p-5">
            <div className="flex items-center gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                <Gift className="size-6" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold">Convide amigos e ganhe</h2>
                <p className="text-sm text-muted-foreground">
                  Recebe <strong className="text-foreground">{REFERRAL_BONUS_MT} MT</strong> por cada amigo que se registar com o seu
                  link e concluir o registo na WorldChat.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="ref-link" className="text-sm font-semibold">
                O seu link de convite
              </label>
              <div className="flex items-center gap-2">
                <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border bg-muted/40 px-3">
                  <Link2 className="size-4 shrink-0 text-primary" />
                  <input
                    id="ref-link"
                    readOnly
                    value={link}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-full w-full min-w-0 bg-transparent font-mono text-xs outline-none"
                  />
                </div>
                <button
                  onClick={copyLink}
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-foreground text-background transition hover:bg-foreground/90"
                  aria-label="Copiar link de convite"
                >
                  <Copy className="size-4" />
                </button>
                <button
                  onClick={shareLink}
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition hover:bg-primary/90"
                  aria-label="Partilhar link de convite"
                >
                  <Share2 className="size-4" />
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                Cada clique no link é contado uma vez por sessão do navegador. A comissão é creditada quando o amigo termina o
                registo.
              </p>
            </div>

            <dl className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-2xl border p-3">
                <dt className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
                  <Link2 className="size-3.5" /> Cliques
                </dt>
                <dd className="font-display text-lg font-bold">{formatCount(clicks)}</dd>
              </div>
              <div className="rounded-2xl border p-3">
                <dt className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
                  <Users className="size-3.5" /> Inscritos
                </dt>
                <dd className="font-display text-lg font-bold">{formatCount(referralUids.length)}</dd>
              </div>
              <div className="rounded-2xl border p-3">
                <dt className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
                  <Gift className="size-3.5" /> Comissão
                </dt>
                <dd className="font-display text-lg font-bold">{formatMT(balance.commissionTotal)}</dd>
              </div>
            </dl>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-display text-base font-semibold">Amigos convidados</h2>
            {referralUids.length === 0 ? (
              <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                Ainda não convidou ninguém. Partilhe o seu link para começar a ganhar {REFERRAL_BONUS_MT} MT por inscrito.
              </p>
            ) : (
              <ul className="flex flex-col divide-y rounded-2xl border">
                {referralUids
                  .sort((a, b) => (referrals?.[b] ?? 0) - (referrals?.[a] ?? 0))
                  .map((uid) => {
                    const u = users[uid]
                    const commission = commissionMap?.[uid]
                    return (
                      <li key={uid} className="flex items-center gap-3 p-3.5">
                        <Avatar user={u} size={40} />
                        <div className="min-w-0 flex-1">
                          {u ? <UserName user={u} className="text-sm" /> : <p className="text-sm font-semibold">Conta em registo</p>}
                          <p className="truncate text-xs text-muted-foreground">
                            {u?.name ?? 'Ainda a concluir o registo'} · {timeAgo(referrals?.[uid] ?? Date.now())}
                          </p>
                        </div>
                        {commission ? (
                          <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
                            +{formatMT(commission.amount)}
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                            A concluir registo
                          </span>
                        )}
                      </li>
                    )
                  })}
              </ul>
            )}
          </section>
        </>
      )}

      {tab === 'historico' && (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-base font-semibold">Histórico de saques</h2>
            {balance.withdrawals.length === 0 ? (
              <p className="text-sm text-muted-foreground">Ainda não fez nenhum pedido de saque.</p>
            ) : (
              <ul className="flex flex-col divide-y rounded-2xl border">
                {balance.withdrawals.map((w) => (
                  <li key={w.id} className="flex items-center gap-3 p-4">
                    <MethodIcon method={w.method} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">
                        {w.method === 'mpesa' ? 'M-Pesa' : 'e-Mola'} · {w.phone}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {timeAgo(w.createdAt)}
                        {w.note ? ` · ${w.note}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-display font-semibold">{formatMT(w.amount)}</span>
                      <StatusPill status={w.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-display text-base font-semibold">Compras e destaques</h2>
            {balance.spends.length === 0 ? (
              <p className="text-sm text-muted-foreground">Ainda não gastou saldo na WorldChat.</p>
            ) : (
              <ul className="flex flex-col divide-y rounded-2xl border">
                {balance.spends.map((s: Spend) => (
                  <li key={s.id} className="flex items-center gap-3 p-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                      <Megaphone className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{s.label}</p>
                      <p className="text-xs text-muted-foreground">{timeAgo(s.createdAt)}</p>
                    </div>
                    <span className="font-display font-semibold">-{formatMT(s.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <PublishStatsModal
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        values={{ views: totalViewsAll, likes: totalLikes, comments: totalComments, followers, posts: balance.mine.length }}
      />
      <StatsShareModal
        open={shareStatsOpen}
        onClose={() => setShareStatsOpen(false)}
        stats={{ views: totalViewsAll, likes: totalLikes, comments: totalComments, followers, posts: balance.mine.length }}
        username={profile.username}
      />
      <WithdrawModal open={open} onClose={() => setOpen(false)} available={balance.available} saved={savedMethod} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border px-3 py-2.5">
      <p className="truncate font-display text-base font-bold leading-tight">{value}</p>
      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{label}</p>
    </div>
  )
}

/** Masks a payout phone like 87* 044* **8 so the full number stays private. */
export function maskPayoutNumber(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (digits.length >= 9) return `${digits.slice(0, 2)}* ${digits.slice(2, 5)}* **${digits.slice(-1)}`
  if (!digits) return '••• ••• •••'
  return `${digits.slice(0, 2)}* ••• •••`
}

function MethodIcon({ method }: { method: 'mpesa' | 'emola' }) {
  return (
    <span
      className={cn(
        'flex size-10 items-center justify-center rounded-xl font-display text-xs font-bold',
        method === 'mpesa' ? 'bg-destructive text-primary-foreground' : 'bg-accent text-accent-foreground',
      )}
    >
      {method === 'mpesa' ? 'M' : 'e'}
    </span>
  )
}

export function StatusPill({ status }: { status: Withdrawal['status'] }) {
  const map = {
    pending: { label: 'Pendente', icon: Clock, cls: 'bg-warning/15 text-warning' },
    paid: { label: 'Pago', icon: CheckCircle2, cls: 'bg-primary/10 text-primary' },
    rejected: { label: 'Rejeitado', icon: XCircle, cls: 'bg-destructive/10 text-destructive' },
  }[status]
  const Icon = map.icon
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold', map.cls)}>
      <Icon className="size-3" /> {map.label}
    </span>
  )
}

const METHODS = [
  { id: 'mpesa', label: 'M-Pesa', hint: 'Vodacom · 84 / 85', available: true, icon: Smartphone },
  { id: 'emola', label: 'e-Mola', hint: 'Movitel · 86 / 87 / 88', available: true, icon: Smartphone },
  { id: 'paypal', label: 'PayPal', hint: 'Indisponível', available: false, icon: CreditCard },
  { id: 'visa', label: 'Visa', hint: 'Indisponível', available: false, icon: CreditCard },
  { id: 'gift', label: 'Gift Card', hint: 'Indisponível', available: false, icon: Gift },
] as const

function WithdrawModal({
  open,
  onClose,
  available,
  saved,
}: {
  open: boolean
  onClose: () => void
  available: number
  saved: SavedMethod | null
}) {
  const { user } = useAuth()
  const [method, setMethod] = useState<'mpesa' | 'emola' | ''>('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [stage, setStage] = useState<'form' | 'processing' | 'done'>('form')
  const [touched, setTouched] = useState(false)

  if (open && !touched && saved) {
    setTouched(true)
    setMethod(saved.method)
    setName(saved.name)
    setPhone(saved.phone)
  }

  function close() {
    if (stage === 'processing') return
    setStage('form')
    setErrors({})
    setAmount('')
    setTouched(false)
    onClose()
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    const value = Number(amount)
    const errs = validateWithdrawal({ method, name, phone, amount: value, available })
    setErrors(errs)
    if (Object.keys(errs).length) return
    setStage('processing')
    try {
      await Promise.all([
        requestWithdrawal(user.uid, { method: method as 'mpesa' | 'emola', name, phone, amount: value }),
        new Promise((r) => setTimeout(r, 1400)),
      ])
      setStage('done')
    } catch {
      toast.error('Não foi possível enviar o pedido. Tente novamente.')
      setStage('form')
    }
  }

  const prefixHint = method === 'mpesa' ? 'Começa com 84 ou 85' : method === 'emola' ? 'Começa com 86, 87 ou 88' : '9 dígitos'

  return (
    <Modal open={open} onClose={close} title="Sacar dinheiro">
      {stage === 'processing' ? (
        <Processing label="A enviar o seu pedido de saque..." />
      ) : stage === 'done' ? (
        <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-warning/15 text-warning">
            <Clock className="size-8" />
          </span>
          <h3 className="font-display text-xl font-bold">Pedido enviado com sucesso</h3>
          <StatusPill status="pending" />
          <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
            O seu saque de <strong className="text-foreground">{formatMT(Number(amount))}</strong> para{' '}
            {method === 'mpesa' ? 'M-Pesa' : 'e-Mola'} {phone} está pendente e será processado pela nossa equipa.
          </p>
          <button onClick={close} className="h-11 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground">
            Concluir
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-5 p-5" noValidate>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">Método de pagamento</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {METHODS.map((m) => {
                const Icon = m.icon
                const selected = method === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!m.available}
                    onClick={() => m.available && setMethod(m.id as 'mpesa' | 'emola')}
                    aria-pressed={selected}
                    className={cn(
                      'relative flex flex-col items-start gap-1 rounded-2xl border-2 p-3 text-left transition',
                      selected ? 'border-primary bg-primary/5' : 'border-border hover:border-foreground/30',
                      !m.available && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    {m.available ? <Icon className="size-5 text-primary" /> : <Lock className="size-5 text-muted-foreground" />}
                    <span className="text-sm font-bold">{m.label}</span>
                    <span className="text-[11px] text-muted-foreground">{m.hint}</span>
                  </button>
                )
              })}
            </div>
            {errors.method && <p className="text-xs font-medium text-destructive">{errors.method}</p>}
          </fieldset>

          <Field label="Nome do beneficiário" error={errors.name} hint="Em letras MAIÚSCULAS, como no registo da conta">
            <input
              value={name}
              onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-ZÀ-Ý ]/g, ''))}
              placeholder="EX: JOÃO CARLOS MACUÁCUA"
              className="h-11 w-full rounded-xl border bg-muted/50 px-3 text-sm font-semibold uppercase tracking-wide outline-none focus:border-primary"
              autoComplete="name"
              maxLength={60}
            />
          </Field>

          <Field label="Número de telefone" error={errors.phone} hint={prefixHint}>
            <div className="flex h-11 items-center rounded-xl border bg-muted/50 focus-within:border-primary">
              <span className="border-r px-3 text-sm font-semibold text-muted-foreground">+258</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 9))}
                inputMode="numeric"
                placeholder={method === 'emola' ? '86 123 4567' : '84 123 4567'}
                className="h-full flex-1 bg-transparent px-3 text-sm font-semibold tracking-wider outline-none"
                autoComplete="tel-national"
              />
              <span className="px-3 text-xs text-muted-foreground">{phone.length}/9</span>
            </div>
          </Field>

          <Field
            label="Valor a sacar (MT)"
            error={errors.amount}
            hint={`Mínimo ${MIN_WITHDRAW_MT} MT · Disponível ${formatMT(available)}`}
          >
            <div className="flex gap-2">
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 7))}
                inputMode="numeric"
                placeholder={String(MIN_WITHDRAW_MT)}
                className="h-11 flex-1 rounded-xl border bg-muted/50 px-3 font-display text-base font-semibold outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={() => setAmount(String(Math.floor(available)))}
                className="rounded-xl border px-4 text-sm font-semibold hover:bg-muted"
              >
                Máx.
              </button>
            </div>
          </Field>

          <button className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground transition hover:bg-primary/90">
            {stage !== 'form' ? <Spinner className="size-4" /> : 'Confirmar saque'}
          </button>
        </form>
      )}
    </Modal>
  )
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint?: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {error ? (
        <span className="text-xs font-medium text-destructive">{error}</span>
      ) : (
        hint && <span className="text-xs text-muted-foreground">{hint}</span>
      )}
    </label>
  )
}
