'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { BadgeCheck, Ban, BellRing, Check, Coins, Copy, ExternalLink, Eye, FileText, KeyRound, Megaphone, RotateCcw, ShieldAlert, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import { TicketCard } from '@/app/(app)/suporte/page'
import {
  adminApproveAd,
  adminApproveVerification,
  adminBoostPost,
  adminClearSuspension,
  adminCreateRecoveryLink,
  adminDecideIdentityCheck,
  adminDeletePost,
  adminGrantBonus,
  adminRejectOrder,
  adminRemoveUser,
  adminResolveReport,
  adminSetAnnouncement,
  adminSetCreatorRequest,
  adminSetMaintenanceAlert,
  adminSetSuspended,
  adminSetTicketStatus,
  adminSetWithdrawal,
  adminUpdateUser,
} from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import {
  ADMIN_EMAILS,
  MEDALS,
  OFFICIAL_USERNAMES,
  formatCount,
  formatDate,
  formatMT,
  formatUSD,
  isOfficialAccount,
  isVerified,
  postKind,
  timeAgo,
  totalViews,
  type MedalId,
} from '@/lib/constants'
import { useAllUsers, useCount, useList, usePosts, useRtdb } from '@/lib/hooks'
import { LazyVideo } from './lazy-video'
import type {
  AdOrder,
  Announcement,
  CreatorRequest,
  IdentityCheck,
  Post,
  Report,
  Ticket,
  UserProfile,
  VerificationOrder,
  Withdrawal,
} from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from './avatar'
import { EmptyState, Modal, Spinner } from './modal'
import { OrderPill } from './order-pill'
import { StatusPill } from './wallet'

const TABS = [
  { id: 'overview', label: 'Visão geral' },
  { id: 'withdrawals', label: 'Saques' },
  { id: 'users', label: 'Utilizadores' },
  { id: 'posts', label: 'Publicações' },
  { id: 'orders', label: 'Pedidos' },
  { id: 'reviews', label: 'Análises' },
  { id: 'reports', label: 'Denúncias' },
  { id: 'tickets', label: 'Suporte' },
  { id: 'settings', label: 'Definições' },
] as const

type TabId = (typeof TABS)[number]['id']

export function AdminPanel({ uid }: { uid?: string }) {
  const { profile, isAdmin } = useAuth()
  const [tab, setTab] = useState<TabId>('overview')

  if (!isAdmin || (uid && uid !== profile?.uid)) {
    return (
      <EmptyState
        icon={<ShieldAlert className="size-8" />}
        title="Acesso restrito"
        text="Esta área é exclusiva da administração da WorldChat."
      />
    )
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6">
      <header className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <ShieldCheck className="size-6" />
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold leading-tight">Painel de administração</h1>
          <p className="truncate text-xs text-muted-foreground">
            Sessão de @{profile?.username} · {profile?.email}
          </p>
        </div>
      </header>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label="Secções do painel">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition',
              tab === t.id ? 'bg-foreground text-background' : 'bg-muted hover:bg-muted/70',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && <OverviewAdmin onNavigate={setTab} />}
      {tab === 'withdrawals' && <WithdrawalsAdmin />}
      {tab === 'users' && <UsersAdmin />}
      {tab === 'posts' && <PostsAdmin />}
      {tab === 'orders' && <OrdersAdmin />}
      {tab === 'reviews' && <IdentityChecksAdmin />}
      {tab === 'reports' && <ReportsAdmin />}
      {tab === 'tickets' && <TicketsAdmin />}
      {tab === 'settings' && <SettingsAdmin />}
    </div>
  )
}

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border bg-card p-4">
      <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{label}</span>
      <span className="font-display text-2xl font-bold leading-none">{value}</span>
      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </div>
  )
}

function OverviewAdmin({ onNavigate }: { onNavigate: (tab: TabId) => void }) {
  const { users } = useAllUsers()
  const { posts } = usePosts(300)
  const { list: withdrawals } = useList<Withdrawal>('withdrawals')
  const { list: verifications } = useList<VerificationOrder>('verificationOrders')
  const { list: ads } = useList<AdOrder>('adOrders')
  const { list: reports } = useList<Report>('reports')
  const { list: tickets } = useList<Ticket>('tickets')
  const { list: identityChecks } = useList<IdentityCheck>('identityChecks')
  const { data: creators } = useRtdb<Record<string, CreatorRequest>>('creatorRequests')

  const userList = Object.values(users)
  const views = posts.reduce((sum, p) => sum + totalViews(p), 0)
  const revenueMt =
    verifications.filter((v) => v.status !== 'rejected').reduce((s, v) => s + v.amountMt, 0) +
    ads.filter((a) => a.status !== 'rejected').reduce((s, a) => s + a.amountMt, 0)
  const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending')
  const pendingChecks = identityChecks.filter((c) => c.status === 'pending')
  const pendingOrders =
    ads.filter((a) => a.status === 'pending').length +
    verifications.filter((v) => v.status === 'pending').length +
    Object.values(creators ?? {}).filter((c) => c.status === 'pending').length +
    pendingChecks.length
  const openReports = reports.filter((r) => r.status === 'open').length
  const openTickets = tickets.filter((t) => t.status !== 'closed').length

  const shortcuts: { tab: TabId; label: string; detail: string }[] = [
    {
      tab: 'withdrawals',
      label: 'Saques',
      detail: pendingWithdrawals.length
        ? `${pendingWithdrawals.length} pendente${pendingWithdrawals.length === 1 ? '' : 's'} · ${formatMT(pendingWithdrawals.reduce((s, w) => s + w.amount, 0))}`
        : 'Sem saques pendentes',
    },
    { tab: 'users', label: 'Utilizadores', detail: `${userList.length} contas registadas` },
    { tab: 'posts', label: 'Publicações', detail: `${posts.length} publicações na plataforma` },
    { tab: 'orders', label: 'Pedidos', detail: pendingOrders ? `${pendingOrders} à espera de aprovação` : 'Nada pendente' },
    {
      tab: 'reviews',
      label: 'Análises de identidade',
      detail: pendingChecks.length
        ? `${pendingChecks.length} em análise · resposta em até 5 h`
        : 'Sem análises pendentes',
    },
    { tab: 'reports', label: 'Denúncias', detail: openReports ? `${openReports} em aberto` : 'Sem denúncias abertas' },
    { tab: 'tickets', label: 'Suporte', detail: openTickets ? `${openTickets} pedidos ativos` : 'Sem pedidos de suporte' },
    { tab: 'settings', label: 'Definições', detail: 'Aviso global e contas oficiais' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <StatCard label="Utilizadores" value={formatCount(userList.length)} />
        <StatCard label="Publicações" value={formatCount(posts.length)} />
        <StatCard label="Visualizações" value={formatCount(views)} />
        <StatCard label="Receita" value={formatMT(revenueMt)} hint="Anúncios e verificações" />
        <StatCard
          label="Saques pendentes"
          value={String(pendingWithdrawals.length)}
          hint={pendingWithdrawals.length ? formatMT(pendingWithdrawals.reduce((s, w) => s + w.amount, 0)) : 'Tudo processado'}
        />
        <StatCard label="Pedidos pendentes" value={String(pendingOrders)} hint="Anúncios, verificações e criadores" />
        <StatCard label="Denúncias abertas" value={String(openReports)} />
        <StatCard label="Suporte ativo" value={String(openTickets)} />
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-semibold">Acesso rápido</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {shortcuts.map((s) => (
            <button
              key={s.tab}
              type="button"
              onClick={() => onNavigate(s.tab)}
              className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3 text-left transition hover:bg-muted/60"
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{s.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{s.detail}</span>
              </span>
              <span aria-hidden className="text-muted-foreground">›</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

function WithdrawalsAdmin() {
  const { list } = useList<Withdrawal>('withdrawals')
  const { users } = useAllUsers()
  const sorted = [...list].sort(
    (a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.createdAt - a.createdAt,
  )
  const pending = sorted.filter((w) => w.status === 'pending')
  if (!sorted.length) return <p className="text-sm text-muted-foreground">Sem pedidos de saque.</p>
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {pending.length} pedido{pending.length === 1 ? '' : 's'} pendente{pending.length === 1 ? '' : 's'} ·{' '}
        {formatMT(pending.reduce((s, w) => s + w.amount, 0))}
      </p>
      <ul className="flex flex-col divide-y rounded-2xl border bg-card">
        {sorted.map((w) => (
          <li key={w.id} className="flex flex-wrap items-center gap-3 p-4">
            <Avatar user={users[w.uid]} size={40} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{w.name}</p>
              <p className="text-xs text-muted-foreground">
                @{users[w.uid]?.username ?? 'conta'} · {w.method === 'mpesa' ? 'M-Pesa' : 'e-Mola'} {w.phone} ·{' '}
                {timeAgo(w.createdAt)}
              </p>
            </div>
            <span className="font-display font-bold">{formatMT(w.amount)}</span>
            {w.status === 'pending' ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => adminSetWithdrawal(w.id, 'paid').then(() => toast.success('Marcado como pago'))}
                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                >
                  Pagar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    adminSetWithdrawal(w.id, 'rejected', 'Dados inválidos').then(() => toast('Saque rejeitado'))
                  }
                  className="rounded-lg bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive"
                >
                  Rejeitar
                </button>
              </div>
            ) : (
              <StatusPill status={w.status} />
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function UsersAdmin() {
  const { users } = useAllUsers()
  const [q, setQ] = useState('')
  const [bonus, setBonus] = useState<Record<string, string>>({})
  const list = Object.values(users)
    .filter((u) => !q || u.username?.includes(q.toLowerCase()) || u.email?.includes(q.toLowerCase()) || u.name?.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.createdAt - a.createdAt)

  return (
    <div className="flex flex-col gap-3">
      <input
        aria-label="Pesquisar utilizadores"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Pesquisar por nome, utilizador ou email"
        className="h-10 rounded-xl bg-muted px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
      />
      {list.length === 0 && <p className="text-sm text-muted-foreground">Nenhum utilizador encontrado.</p>}
      {list.map((u) => (
        <UserAdminCard
          key={u.uid}
          user={u}
          bonusValue={bonus[u.uid] ?? ''}
          onBonusChange={(v) => setBonus((prev) => ({ ...prev, [u.uid]: v }))}
          onBonusGiven={() => setBonus((prev) => ({ ...prev, [u.uid]: '' }))}
        />
      ))}
    </div>
  )
}

function UserAdminCard({
  user: u,
  bonusValue,
  onBonusChange,
  onBonusGiven,
}: {
  user: UserProfile
  bonusValue: string
  onBonusChange: (v: string) => void
  onBonusGiven: () => void
}) {
  const official = isOfficialAccount(u)
  const verified = isVerified(u)
  const [suspendOpen, setSuspendOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [suspending, setSuspending] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [removeOpen, setRemoveOpen] = useState(false)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [requesting, setRequesting] = useState(false)

  async function requestDocuments() {
    if (requesting || official) return
    setRequesting(true)
    try {
      await adminSetSuspended(
        u.uid,
        'A administração pediu a verificação da sua identidade. Envie uma imagem do documento e um retrato para continuar a usar a WorldChat.',
      )
      toast.success(`Documentos de verificação pedidos a @${u.username}.`)
    } catch {
      toast.error('Não foi possível pedir os documentos.')
    } finally {
      setRequesting(false)
    }
  }

  async function removeProfile() {
    if (removeBusy) return
    setRemoveBusy(true)
    try {
      await adminRemoveUser(u.uid)
      toast.success(`Perfil de @${u.username} removido.`)
      setRemoveOpen(false)
      setDetailsOpen(false)
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível remover o perfil.')
    } finally {
      setRemoveBusy(false)
    }
  }

  async function grantBonus() {
    const amount = Math.floor(Number(bonusValue))
    if (!Number.isFinite(amount) || amount < 1) return toast.error('Escreva um valor válido em MT.')
    await adminGrantBonus(u.uid, amount)
    toast.success(`Bónus de ${formatMT(amount)} atribuído a @${u.username}.`)
    onBonusGiven()
  }

  async function suspendAccount() {
    if (suspending) return
    setSuspending(true)
    try {
      await adminSetSuspended(u.uid, reason)
      toast.success(`Conta de @${u.username} suspensa.`)
      setReason('')
      setSuspendOpen(false)
    } catch {
      toast.error('Sem ligação. Tente novamente.')
    } finally {
      setSuspending(false)
    }
  }

  async function reactivateAccount() {
    if (suspending) return
    setSuspending(true)
    try {
      await adminClearSuspension(u.uid)
      toast.success(`Conta de @${u.username} reativada.`)
    } catch {
      toast.error('Sem ligação. Tente novamente.')
    } finally {
      setSuspending(false)
    }
  }

  return (
    <div className={cn('flex flex-col gap-3 rounded-2xl border bg-card p-4', u.suspended && 'border-destructive/40')}>
      <div className="flex items-center gap-3">
        <Avatar user={u} size={42} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <UserName user={u} className="text-sm" />
            {official && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                <BadgeCheck className="size-3" /> Oficial
              </span>
            )}
            {u.suspended && (
              <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-bold text-destructive">
                <Ban className="size-3" /> Suspenso
              </span>
            )}
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {u.name} · {u.email}
          </p>
        </div>
        {u.username && (
          <Link href={`/u/${u.username}`} className="shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition hover:bg-muted">
            Ver perfil
          </Link>
        )}
        <button
          type="button"
          disabled={official}
          title={official ? 'Contas oficiais estão sempre verificadas.' : undefined}
          onClick={() => adminUpdateUser(u.uid, { verified: !u.verified })}
          className={cn(
            'shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:cursor-default disabled:opacity-100',
            verified ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/70',
          )}
        >
          {verified ? 'Verificado' : 'Verificar'}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setDetailsOpen(true)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition hover:bg-muted"
        >
          <Eye className="size-3.5" /> Detalhes
        </button>
        <button
          type="button"
          disabled={requesting || official}
          onClick={requestDocuments}
          title={official ? 'Contas oficiais não precisam de verificação.' : undefined}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition hover:bg-muted disabled:opacity-40"
        >
          <FileText className="size-3.5" /> {requesting ? 'A pedir...' : 'Pedir documentos'}
        </button>
        <button
          type="button"
          disabled={official}
          onClick={() => setRemoveOpen(true)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-destructive/30 px-3 text-xs font-bold text-destructive transition hover:bg-destructive/10 disabled:opacity-40"
        >
          <Trash2 className="size-3.5" /> Remover perfil
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-xs font-semibold">
          Seguidores bónus
          <input
            type="number"
            min={0}
            defaultValue={u.bonusFollowers ?? 0}
            aria-label={`Seguidores bónus de ${u.username}`}
            onBlur={(e) => adminUpdateUser(u.uid, { bonusFollowers: Math.max(0, Number(e.target.value) || 0) })}
            className="h-8 w-20 rounded-lg border px-2"
          />
        </label>
        <label className="flex items-center gap-2 text-xs font-semibold">
          Bónus MT
          <input
            type="number"
            min={1}
            value={bonusValue}
            onChange={(e) => onBonusChange(e.target.value)}
            aria-label={`Bónus em MT para ${u.username}`}
            placeholder="0"
            className="h-8 w-20 rounded-lg border px-2"
          />
          <button type="button" onClick={grantBonus} className="inline-flex h-8 items-center gap-1 rounded-lg bg-foreground px-2.5 text-xs font-bold text-background">
            <Coins className="size-3.5" /> Atribuir
          </button>
        </label>
        {(Object.keys(MEDALS) as MedalId[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => adminUpdateUser(u.uid, { medals: { ...(u.medals ?? {}), [m]: !u.medals?.[m] } })}
            className={cn(
              'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
              u.medals?.[m] && 'border-primary bg-primary/10 text-primary',
            )}
          >
            {MEDALS[m].label}
          </button>
        ))}
      </div>

      {u.suspended ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-destructive/25 bg-destructive/[0.05] px-3 py-2">
          <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">
            <span className="font-semibold text-destructive">Conta suspensa</span>
            {u.suspendedReason ? ` · ${u.suspendedReason}` : ''}
            {u.suspendedAt ? ` · ${timeAgo(u.suspendedAt)}` : ''}
            <br />O dono pode enviar documento e retrato na aba Análises para pedir a revisão rápida.
          </p>
          <button
            type="button"
            disabled={suspending}
            onClick={reactivateAccount}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground transition disabled:opacity-50"
          >
            <RotateCcw className="size-3.5" /> Reativar
          </button>
        </div>
      ) : suspendOpen ? (
        <div className="flex flex-col gap-2 rounded-xl border border-destructive/25 bg-destructive/[0.04] p-2.5">
          <label htmlFor={`suspend-${u.uid}`} className="text-[11px] font-bold uppercase tracking-widest text-destructive">
            Motivo da suspensão
          </label>
          <input
            id={`suspend-${u.uid}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={240}
            placeholder="Ex.: Conteúdo que viola os termos da WorldChat"
            className="h-9 rounded-lg border bg-background px-2.5 text-xs outline-none focus:border-foreground"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={suspending}
              onClick={suspendAccount}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-destructive px-3 text-xs font-bold text-primary-foreground transition disabled:opacity-50"
            >
              <Ban className="size-3.5" /> {suspending ? 'A suspender...' : 'Confirmar suspensão'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSuspendOpen(false)
                setReason('')
              }}
              className="h-8 rounded-lg bg-muted px-3 text-xs font-semibold transition hover:bg-muted/70"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setSuspendOpen(true)}
          className="inline-flex h-8 items-center gap-1.5 self-start rounded-lg border border-destructive/30 px-3 text-xs font-bold text-destructive transition hover:bg-destructive/10"
        >
          <Ban className="size-3.5" /> Suspender conta
        </button>
      )}

      {detailsOpen && (
        <UserDetailsDialog
          user={u}
          onClose={() => setDetailsOpen(false)}
          onRequestDocuments={requestDocuments}
          onRemove={() => setRemoveOpen(true)}
          requesting={requesting}
        />
      )}

      <Modal
        open={removeOpen}
        onClose={() => {
          if (!removeBusy) setRemoveOpen(false)
        }}
        title="Remover perfil permanentemente"
        className="sm:max-w-md"
      >
        <div className="flex flex-col gap-4 p-5">
          <p className="text-sm leading-relaxed">
            Vai remover <strong>@{u.username || u.name}</strong> ({u.email}) e todas as suas publicações, comentários,
            seguidores, mensagens, encomendas e dados. O acesso da conta é apagado e não pode ser recuperado.
          </p>
          <p className="rounded-xl border border-destructive/25 bg-destructive/[0.06] p-3 text-xs leading-relaxed text-destructive">
            Se só quer que a pessoa envie documentos de verificação, use «Banir» ou «Pedir documentos» em vez de remover.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={removeBusy}
              onClick={() => setRemoveOpen(false)}
              className="h-10 rounded-full border px-5 text-sm font-semibold transition hover:bg-muted disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={removeBusy}
              onClick={removeProfile}
              className="h-10 rounded-full bg-destructive px-5 text-sm font-semibold text-background transition hover:bg-destructive/90 disabled:opacity-50"
            >
              {removeBusy ? 'A remover...' : 'Remover definitivamente'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function UserDetailsDialog({
  user: u,
  onClose,
  onRequestDocuments,
  onRemove,
  requesting,
}: {
  user: UserProfile
  onClose: () => void
  onRequestDocuments: () => void
  onRemove: () => void
  requesting: boolean
}) {
  const followers = useCount(`followers/${u.uid}`) + (u.bonusFollowers ?? 0)
  const following = useCount(`following/${u.uid}`)
  const friends = useCount(`friends/${u.uid}`)
  const { posts } = usePosts()
  const postCount = posts.filter((p) => p.uid === u.uid).length
  const [recoveryLink, setRecoveryLink] = useState('')
  const [recoveryBusy, setRecoveryBusy] = useState(false)
  const [recoveryCopied, setRecoveryCopied] = useState(false)

  async function createRecoveryLink() {
    if (recoveryBusy) return
    setRecoveryBusy(true)
    setRecoveryCopied(false)
    try {
      const { link } = await adminCreateRecoveryLink(u.uid)
      setRecoveryLink(link)
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível gerar o link de recuperação.')
    } finally {
      setRecoveryBusy(false)
    }
  }

  async function copyRecoveryLink() {
    if (!recoveryLink) return
    try {
      await navigator.clipboard.writeText(recoveryLink)
      setRecoveryCopied(true)
      toast.success('Link copiado.')
      return
    } catch {
      /* clipboard may be blocked inside embeds, fall back to selecting the field below */
    }
    const field = document.getElementById('admin-recovery-link') as HTMLTextAreaElement | null
    if (field) {
      field.focus()
      field.select()
      const copied = document.execCommand?.('copy')
      setRecoveryCopied(Boolean(copied))
      if (copied) toast.success('Link copiado.')
    }
  }

  const rows: [string, string][] = [
    ['ID da conta', u.uid],
    ['Email', u.email || '—'],
    ['Nome', u.name || '—'],
    ['Utilizador', u.username ? `@${u.username}` : '—'],
    ['Estado', u.suspended ? `Suspenso${u.suspendedReason ? ` · ${u.suspendedReason}` : ''}` : 'Ativo'],
    ['Verificação', isVerified(u) ? 'Verificado' : 'Não verificado'],
    ['Seguidores', String(followers)],
    ['A seguir', String(following)],
    ['Amigos', String(friends)],
    ['Publicações', String(postCount)],
    ['Conta criada', formatDate(u.createdAt)],
    ['Último acesso', u.lastSeen ? timeAgo(u.lastSeen) : '—'],
  ]
  return (
    <Modal open onClose={onClose} title={`Dados de @${u.username || u.name}`} className="sm:max-w-lg">
      <div className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto p-5">
        <div className="flex items-center gap-3">
          <Avatar user={u} size={52} />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{u.name || u.username}</p>
            <p className="truncate text-xs text-muted-foreground">{u.email}</p>
          </div>
        </div>
        <dl className="flex flex-col divide-y rounded-2xl border bg-card">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-4 px-3.5 py-2.5">
              <dt className="shrink-0 text-xs font-semibold text-muted-foreground">{label}</dt>
              <dd className="min-w-0 break-words text-right text-xs font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        {!isOfficialAccount(u) && (
          <div className="flex flex-col gap-2.5 rounded-2xl border bg-muted/40 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-bold">
              <KeyRound className="size-3.5 text-primary" aria-hidden /> Ajuda de início de sessão
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Se a pessoa não consegue receber o email de recuperação, gere uma ligação para definir uma nova
              palavra-passe e envie-a por WhatsApp, SMS ou outro meio. A ligação funciona uma única vez e expira em
              cerca de uma hora.
            </p>
            {recoveryLink ? (
              <>
                <textarea
                  id="admin-recovery-link"
                  readOnly
                  rows={3}
                  value={recoveryLink}
                  aria-label={`Link de recuperação de @${u.username || u.name}`}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full resize-none break-all rounded-xl border bg-background p-2.5 text-[11px] leading-relaxed outline-none focus:ring-2 focus:ring-primary/30"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={copyRecoveryLink}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-foreground px-4 text-xs font-bold text-background transition hover:bg-foreground/90"
                  >
                    {recoveryCopied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                    {recoveryCopied ? 'Copiado' : 'Copiar link'}
                  </button>
                  <button
                    type="button"
                    disabled={recoveryBusy}
                    onClick={createRecoveryLink}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-bold transition hover:bg-muted disabled:opacity-50"
                  >
                    {recoveryBusy ? 'A gerar...' : 'Gerar novo link'}
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Não abra a ligação neste dispositivo: ela só pode ser usada uma vez e é para a pessoa.
                </p>
              </>
            ) : (
              <button
                type="button"
                disabled={recoveryBusy}
                onClick={createRecoveryLink}
                className="inline-flex h-9 items-center gap-1.5 self-start rounded-full border px-4 text-xs font-bold transition hover:bg-muted disabled:opacity-50"
              >
                <KeyRound className="size-3.5" aria-hidden /> {recoveryBusy ? 'A gerar...' : 'Gerar link de recuperação'}
              </button>
            )}
          </div>
        )}
        {!isOfficialAccount(u) && (
          <div className="flex flex-wrap gap-2">
            {!u.suspended && (
              <button
                type="button"
                disabled={requesting}
                onClick={onRequestDocuments}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-bold transition hover:bg-muted disabled:opacity-50"
              >
                <FileText className="size-3.5" /> {requesting ? 'A pedir...' : 'Pedir documentos'}
              </button>
            )}
            <button
              type="button"
              onClick={onRemove}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-destructive/30 px-4 text-xs font-bold text-destructive transition hover:bg-destructive/10"
            >
              <Trash2 className="size-3.5" /> Remover perfil
            </button>
          </div>
        )}
        {u.username && (
          <Link
            href={`/u/${u.username}`}
            className="inline-flex items-center gap-1.5 self-start text-xs font-semibold text-primary hover:underline"
          >
            Abrir perfil público <ExternalLink className="size-3" aria-hidden />
          </Link>
        )}
      </div>
    </Modal>
  )
}

function PostPreview({ post }: { post: Post }) {
  const kind = postKind(post)
  if (kind === 'balance') {
    return (
      <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/10 p-2 text-center">
        <p className="text-[10px] font-bold leading-tight text-primary">Saldo publicado</p>
      </div>
    )
  }
  if (kind === 'stats') {
    return (
      <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/10 p-2 text-center">
        <p className="text-[10px] font-bold leading-tight text-primary">Estatísticas publicadas</p>
      </div>
    )
  }
  if (kind === 'text') {
    return (
      <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/10 p-1.5">
        <p className="line-clamp-4 text-center text-[9px] font-semibold leading-tight text-primary">{post.caption || 'Texto'}</p>
      </div>
    )
  }
  return (
    <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-muted">
      {kind === 'video' ? (
        <LazyVideo src={post.mediaUrl ?? ''} className="size-full object-cover" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.mediaUrl} alt="" className="size-full object-cover" loading="lazy" />
      )}
    </div>
  )
}

/** In-app confirmation sheet, since native confirm() is blocked inside embeds and previews. */
function ConfirmDeleteDialog({
  open,
  title = 'Eliminar publicação',
  confirmLabel = 'Eliminar publicação',
  busy,
  onClose,
  onConfirm,
  children,
}: {
  open: boolean
  title?: string
  confirmLabel?: string
  busy: boolean
  onClose: () => void
  onConfirm: () => void
  children: ReactNode
}) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onClose()
      }}
      title={title}
      className="sm:max-w-md"
    >
      <div className="flex flex-col gap-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {children}
        <p className="text-xs leading-relaxed text-muted-foreground">
          Gostos, comentários e visualizações desta publicação também são removidos. Esta ação não pode ser anulada.
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-10 rounded-xl bg-muted px-4 text-sm font-semibold transition hover:bg-muted/70 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-destructive px-4 text-sm font-bold text-primary-foreground transition hover:bg-destructive/90 disabled:opacity-60"
          >
            {busy ? <Spinner className="size-4" /> : <Trash2 className="size-4" />}
            {busy ? 'A eliminar...' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function PostsAdmin() {
  const { posts } = usePosts(300)
  const { users } = useAllUsers()
  const [q, setQ] = useState('')
  const [pending, setPending] = useState<Post | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [removed, setRemoved] = useState<string[]>([])
  const handle = (post: Post) => users[post.uid]?.username ?? 'conta'
  const list = posts.filter((p) => {
    if (removed.includes(p.id)) return false
    if (!q) return true
    const needle = q.toLowerCase()
    return (
      users[p.uid]?.username?.toLowerCase().includes(needle) ||
      p.caption?.toLowerCase().includes(needle)
    )
  })

  async function confirmDelete() {
    if (!pending || deletingId) return
    const target = pending
    setDeletingId(target.id)
    try {
      await adminDeletePost(target.id)
      setRemoved((prev) => [...prev, target.id])
      setPending(null)
      toast.success(`Publicação de @${handle(target)} eliminada.`)
    } catch {
      toast.error('Não foi possível eliminar a publicação. Tente novamente.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <input
        aria-label="Pesquisar publicações"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Pesquisar por utilizador ou texto"
        className="h-10 rounded-xl bg-muted px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
      />
      <p className="px-1 text-xs text-muted-foreground">
        {list.length} {list.length === 1 ? 'publicação' : 'publicações'}
      </p>
      {list.length === 0 && <p className="text-sm text-muted-foreground">Sem publicações.</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((p) => (
          <li key={p.id} className="flex gap-3 rounded-2xl border bg-card p-3">
            <PostPreview post={p} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/p/${p.id}`} className="truncate text-sm font-semibold hover:underline">
                  @{handle(p)}
                </Link>
                <button
                  type="button"
                  onClick={() => setPending(p)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-xs font-bold text-destructive transition hover:bg-destructive/20"
                  aria-label={`Eliminar publicação de ${handle(p)}`}
                >
                  <Trash2 className="size-3.5" /> Eliminar
                </button>
              </div>
              {p.caption && <p className="line-clamp-2 text-xs text-muted-foreground">{p.caption}</p>}
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Eye className="size-3.5" /> {totalViews(p)} visualizações · {timeAgo(p.createdAt)}
              </p>
              <label className="flex items-center gap-2 text-xs font-semibold">
                Bónus
                <input
                  type="number"
                  min={0}
                  defaultValue={p.bonusViews ?? 0}
                  aria-label={`Visualizações bónus da publicação de ${handle(p)}`}
                  onBlur={(e) => adminBoostPost(p.id, Math.max(0, Number(e.target.value) || 0))}
                  className="h-8 w-20 rounded-lg border px-2"
                />
              </label>
            </div>
          </li>
        ))}
      </ul>

      <ConfirmDeleteDialog
        open={pending !== null}
        busy={deletingId !== null}
        onClose={() => setPending(null)}
        onConfirm={confirmDelete}
      >
        {pending && (
          <>
            <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
              <PostPreview post={pending} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">@{handle(pending)}</p>
                <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {pending.caption || 'Sem descrição'}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">{timeAgo(pending.createdAt)}</p>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-foreground/80">
              Eliminar a publicação de <span className="font-semibold">@{handle(pending)}</span>?
            </p>
          </>
        )}
      </ConfirmDeleteDialog>
    </div>
  )
}

function OrdersAdmin() {
  const { list: verifications } = useList<VerificationOrder>('verificationOrders')
  const { list: ads } = useList<AdOrder>('adOrders')
  const { data: creators } = useRtdb<Record<string, CreatorRequest>>('creatorRequests')
  const { users } = useAllUsers()
  const sortedVer = [...verifications].sort(
    (a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.createdAt - a.createdAt,
  )
  const sortedAds = [...ads].sort(
    (a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.createdAt - a.createdAt,
  )
  const creatorList = Object.values(creators ?? {}).sort(
    (a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.createdAt - a.createdAt,
  )
  const [rejecting, setRejecting] = useState<{ collection: 'verificationOrders' | 'adOrders'; id: string; label: string } | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectBusy, setRejectBusy] = useState(false)

  async function confirmReject() {
    if (!rejecting || rejectBusy) return
    setRejectBusy(true)
    try {
      await adminRejectOrder(rejecting.collection, rejecting.id, rejectReason)
      toast('Pedido recusado. O motivo ficou visível para o utilizador.')
      setRejecting(null)
      setRejectReason('')
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível recusar o pedido.')
    } finally {
      setRejectBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold">
          Verificações ({sortedVer.filter((v) => v.status === 'pending').length} pendentes)
        </h2>
        {sortedVer.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem pedidos de verificação.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-2xl border bg-card">
            {sortedVer.map((v) => (
              <li key={v.id} className="flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar user={users[v.uid]} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      @{users[v.uid]?.username ?? v.uid.slice(0, 6)}
                      {v.name ? <span className="font-normal text-muted-foreground"> · {v.name}</span> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatMT(v.amountMt)} · {v.method === 'mpesa' ? 'M-Pesa' : v.method === 'emola' ? 'e-Mola' : 'Carteira'}
                      {v.phone ? ` · ${v.phone}` : ''} · {timeAgo(v.createdAt)}
                    </p>
                  </div>
                  {v.status === 'pending' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          adminApproveVerification(v)
                            .then(() => toast.success('Verificação ativada'))
                            .catch(() => toast.error('Não foi possível aprovar.'))
                        }
                        className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                      >
                        Aprovar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRejecting({
                            collection: 'verificationOrders',
                            id: v.id,
                            label: `Verificação de @${users[v.uid]?.username ?? v.uid.slice(0, 6)}`,
                          })
                        }
                        className="rounded-lg bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive"
                      >
                        Recusar
                      </button>
                    </div>
                  ) : (
                    <OrderPill status={v.status} />
                  )}
                </div>
                {v.paymentProof && <ProofBlock text={v.paymentProof} />}
                {v.status === 'rejected' && v.rejectionReason && (
                  <p className="text-xs leading-relaxed text-destructive">Motivo enviado: {v.rejectionReason}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold">
          Anúncios ({sortedAds.filter((a) => a.status === 'pending').length} pendentes)
        </h2>
        {sortedAds.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem pedidos de anúncio.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-2xl border bg-card">
            {sortedAds.map((a) => (
              <li key={a.id} className="flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar user={users[a.uid]} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {a.sponsor} · @{users[a.uid]?.username ?? a.uid.slice(0, 6)}
                      {a.name ? <span className="font-normal text-muted-foreground"> · {a.name}</span> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatUSD(a.budgetUsd)} ({formatMT(a.amountMt)}) · {a.days} {a.days === 1 ? 'dia' : 'dias'}
                      {a.location ? ` · ${a.location}` : ''} · {a.method === 'wallet' ? 'Carteira' : a.method === 'mpesa' ? 'M-Pesa' : 'e-Mola'}
                      {a.phone ? ` · ${a.phone}` : ''} · {timeAgo(a.createdAt)}
                    </p>
                  </div>
                  {a.status === 'pending' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          adminApproveAd(a)
                            .then(() => toast.success('Anúncio ativado'))
                            .catch(() => toast.error('Não foi possível aprovar.'))
                        }
                        className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                      >
                        Aprovar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRejecting({
                            collection: 'adOrders',
                            id: a.id,
                            label: `Anúncio de ${a.sponsor}`,
                          })
                        }
                        className="rounded-lg bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive"
                      >
                        Recusar
                      </button>
                    </div>
                  ) : (
                    <OrderPill status={a.status} />
                  )}
                </div>
                {a.paymentProof && <ProofBlock text={a.paymentProof} />}
                {a.status === 'rejected' && a.rejectionReason && (
                  <p className="text-xs leading-relaxed text-destructive">Motivo enviado: {a.rejectionReason}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold">Pedidos de criador</h2>
        {creatorList.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem pedidos de monetização.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-2xl border bg-card">
            {creatorList.map((c) => (
              <li key={c.uid} className="flex flex-wrap items-center gap-3 p-4">
                <Avatar user={users[c.uid]} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">@{users[c.uid]?.username ?? c.uid.slice(0, 6)}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.followers} seguidores · {c.posts} publicações · {c.views} visualizações · {timeAgo(c.createdAt)}
                  </p>
                </div>
                {c.status === 'pending' ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => adminSetCreatorRequest(c.uid, 'approved').then(() => toast.success('Criador aprovado'))}
                      className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                    >
                      Aprovar
                    </button>
                    <button
                      type="button"
                      onClick={() => adminSetCreatorRequest(c.uid, 'rejected').then(() => toast('Pedido recusado'))}
                      className="rounded-lg bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive"
                    >
                      Recusar
                    </button>
                  </div>
                ) : (
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                      c.status === 'approved' ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive',
                    )}
                  >
                    {c.status === 'approved' ? 'Aprovado' : 'Recusado'}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal
        open={Boolean(rejecting)}
        onClose={() => {
          if (rejectBusy) return
          setRejecting(null)
          setRejectReason('')
        }}
        title="Recusar pedido"
      >
        <div className="flex flex-col gap-3 p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {rejecting?.label}. Escreva o motivo que o utilizador vai ver na sua conta.
          </p>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Motivo da recusa
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value.slice(0, 400))}
              rows={3}
              placeholder="Ex: A mensagem de confirmação não corresponde a nenhuma transferência para 853984699."
              className="resize-none rounded-xl border bg-muted/40 p-3 text-sm font-normal leading-relaxed outline-none focus:border-foreground focus:bg-background"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={rejectBusy}
              onClick={confirmReject}
              className="h-10 rounded-full bg-destructive px-5 text-sm font-semibold text-background transition hover:bg-destructive/90 disabled:opacity-50"
            >
              {rejectBusy ? 'A recusar...' : 'Confirmar recusa'}
            </button>
            <button
              type="button"
              disabled={rejectBusy}
              onClick={() => {
                setRejecting(null)
                setRejectReason('')
              }}
              className="h-10 rounded-full border px-5 text-sm font-semibold transition hover:bg-muted"
            >
              Cancelar
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function ProofBlock({ text }: { text: string }) {
  return (
    <div className="rounded-xl bg-muted/50 px-3.5 py-3">
      <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Mensagem de confirmação</p>
      <p className="mt-1 whitespace-pre-line break-words text-xs leading-relaxed text-foreground/90">{text}</p>
    </div>
  )
}

function reviewDeadlineLabel(due: number) {
  const ms = due - Date.now()
  if (ms <= 0) return 'prazo de 5 h terminou — responder já'
  const minutes = Math.ceil(ms / 60000)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h <= 0) return `faltam ${m} min`
  return m ? `faltam ${h} h ${m} min` : `faltam ${h} h`
}

function IdentityChecksAdmin() {
  const { profile } = useAuth()
  const { list } = useList<IdentityCheck>('identityChecks')
  const { users } = useAllUsers()
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busyUid, setBusyUid] = useState<string | null>(null)
  const sorted = [...list].sort(
    (a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.createdAt - a.createdAt,
  )

  async function decide(check: IdentityCheck, approve: boolean) {
    if (busyUid) return
    setBusyUid(check.uid)
    try {
      const res = await adminDecideIdentityCheck(check.uid, {
        approve,
        message: notes[check.uid] ?? '',
        reviewerUid: profile?.uid,
      })
      toast.success(
        approve
          ? res.outcome === 'unbanned'
            ? 'Conta desbanida e ativada.'
            : 'Conta ativada e verificada.'
          : 'Análise recusada e dono notificado.',
      )
      setNotes((prev) => ({ ...prev, [check.uid]: '' }))
    } catch {
      toast.error('Sem ligação. Tente novamente.')
    } finally {
      setBusyUid(null)
    }
  }

  if (!sorted.length) {
    return (
      <p className="text-sm text-muted-foreground">
        Sem pedidos de análise de identidade. Quando um dono enviar documento e retrato, o pedido aparece aqui.
      </p>
    )
  }

  const pending = sorted.filter((c) => c.status === 'pending').length

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {pending
          ? `${pending} pedido${pending === 1 ? '' : 's'} à espera de resposta rápida · prazo de 5 horas por pedido.`
          : 'Todas as análises foram respondidas.'}
      </p>
      <ul className="flex flex-col gap-3">
        {sorted.map((c) => {
          const owner = users[c.uid]
          const username = owner?.username ?? c.uid.slice(0, 6)
          const waiting = c.status === 'pending'
          const noteId = `review-note-${c.uid}`
          return (
            <li key={c.uid} className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
              <div className="flex items-center gap-3">
                <Avatar user={owner} size={38} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">@{username}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {owner?.name ? `${owner.name} · ` : ''}Enviado {timeAgo(c.createdAt)}
                  </p>
                </div>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                    c.status === 'pending'
                      ? 'bg-warning/15 text-warning'
                      : c.status === 'approved'
                        ? 'bg-primary/10 text-primary'
                        : 'bg-destructive/10 text-destructive',
                  )}
                >
                  {c.status === 'pending'
                    ? 'Em análise'
                    : c.status === 'approved'
                      ? c.outcome === 'unbanned'
                        ? 'Desbanida'
                        : 'Ativada'
                      : 'Recusada'}
                </span>
              </div>

              {waiting && (
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-warning">
                  <span className="inline-block size-1.5 rounded-full bg-warning" aria-hidden />
                  Resposta rápida: {reviewDeadlineLabel(c.reviewDueAt)}
                </p>
              )}

              {owner?.suspended && (
                <p className="flex items-start gap-1.5 rounded-xl border border-destructive/25 bg-destructive/[0.05] px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                  <Ban className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />
                  <span>
                    <span className="font-semibold text-destructive">Conta suspensa.</span>{' '}
                    {owner.suspendedReason || 'Sem motivo registado.'}
                  </span>
                </p>
              )}

              <div className="grid grid-cols-2 gap-2">
                <EvidenceShot href={c.documentUrl} src={c.documentUrl} label="Documento" username={username} icon={<FileText className="size-3.5" />} />
                <EvidenceShot href={c.portraitUrl} src={c.portraitUrl} label="Retrato" username={username} icon={<UserRound className="size-3.5" />} />
              </div>

              {waiting ? (
                <>
                  <label htmlFor={noteId} className="text-[11px] font-semibold text-muted-foreground">
                    Mensagem para o dono da conta (opcional)
                  </label>
                  <textarea
                    id={noteId}
                    rows={2}
                    maxLength={400}
                    value={notes[c.uid] ?? ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [c.uid]: e.target.value }))}
                    placeholder="Ex.: Desbanimos a sua conta. Evite publicar conteúdo repetido."
                    className="resize-none rounded-xl border bg-muted/40 p-2.5 text-sm leading-relaxed outline-none focus:border-foreground focus:bg-background"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyUid === c.uid}
                      onClick={() => decide(c, true)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
                    >
                      <ShieldCheck className="size-3.5" />
                      {busyUid === c.uid ? 'A guardar...' : owner?.suspended ? 'Desbanir e ativar' : 'Ativar conta'}
                    </button>
                    <button
                      type="button"
                      disabled={busyUid === c.uid}
                      onClick={() => decide(c, false)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-destructive/10 px-3.5 text-xs font-bold text-destructive transition hover:bg-destructive/15 disabled:opacity-50"
                    >
                      Recusar e pedir novos documentos
                    </button>
                  </div>
                </>
              ) : (
                <p className="rounded-xl bg-muted/50 px-3 py-2 text-xs leading-relaxed">
                  <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Resposta enviada{c.decidedAt ? ` · ${timeAgo(c.decidedAt)}` : ''}
                  </span>
                  {c.message}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function EvidenceShot({
  href,
  src,
  label,
  username,
  icon,
}: {
  href: string
  src: string
  label: string
  username: string
  icon: React.ReactNode
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative block overflow-hidden rounded-xl border bg-muted focus-visible:ring-2 focus-visible:ring-primary"
      aria-label={`Abrir ${label.toLowerCase()} de @${username}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={`${label} de @${username}`}
        loading="lazy"
        className="h-36 w-full object-cover transition duration-300 group-hover:scale-[1.02]"
      />
      <span className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-foreground/65 px-2.5 py-1.5 text-[11px] font-semibold text-background backdrop-blur-sm">
        <span className="flex items-center gap-1">
          {icon} {label}
        </span>
        <ExternalLink className="size-3.5" aria-hidden />
      </span>
    </a>
  )
}

function ReportsAdmin() {
  const { list: reports } = useList<Report>('reports')
  const { users } = useAllUsers()
  const [pending, setPending] = useState<Report | null>(null)
  const [deleting, setDeleting] = useState(false)
  const { data: targetPost } = useRtdb<Post>(pending?.targetType === 'post' ? `posts/${pending.targetId}` : null)
  const sorted = [...reports].sort(
    (a, b) => Number(b.status === 'open') - Number(a.status === 'open') || b.createdAt - a.createdAt,
  )

  async function confirmDelete() {
    if (!pending || deleting) return
    const report = pending
    setDeleting(true)
    try {
      await adminDeletePost(report.targetId)
      await adminResolveReport(report.id).catch(() => {})
      setPending(null)
      toast.success('Publicação eliminada e denúncia resolvida.')
    } catch {
      toast.error('Não foi possível eliminar a publicação. Tente novamente.')
    } finally {
      setDeleting(false)
    }
  }

  if (!sorted.length) return <p className="text-sm text-muted-foreground">Sem denúncias.</p>

  return (
    <>
      <ul className="flex flex-col divide-y rounded-2xl border bg-card">
        {sorted.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 p-4">
            <Avatar user={users[r.reporterUid]} size={40} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {r.reason} ·{' '}
                <span className="font-normal text-muted-foreground">
                  {r.targetType === 'user' ? 'utilizador' : r.targetType === 'post' ? 'publicação' : 'mensagem'}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                Por @{users[r.reporterUid]?.username ?? r.reporterUid.slice(0, 6)}
                {r.targetUid ? ` · alvo @${users[r.targetUid]?.username ?? r.targetUid.slice(0, 6)}` : ''} ·{' '}
                {timeAgo(r.createdAt)}
              </p>
              {r.note && <p className="mt-1 text-xs leading-relaxed text-foreground/80">“{r.note}”</p>}
            </div>
            {r.status === 'open' ? (
              <div className="flex gap-2">
                {r.targetType === 'post' && (
                  <button
                    type="button"
                    onClick={() => setPending(r)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive transition hover:bg-destructive/20"
                  >
                    <Trash2 className="size-3.5" /> Eliminar publicação
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => adminResolveReport(r.id).then(() => toast.success('Denúncia resolvida'))}
                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                >
                  Marcar resolvida
                </button>
              </div>
            ) : (
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">Resolvida</span>
            )}
          </li>
        ))}
      </ul>

      <ConfirmDeleteDialog
        open={pending !== null}
        busy={deleting}
        onClose={() => setPending(null)}
        onConfirm={confirmDelete}
        confirmLabel="Eliminar e resolver"
      >
        {pending && (
          <>
            {targetPost ? (
              <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
                <PostPreview post={{ ...targetPost, id: pending.targetId }} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">@{users[targetPost.uid]?.username ?? 'conta'}</p>
                  <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {targetPost.caption || 'Sem descrição'}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{timeAgo(targetPost.createdAt)}</p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-muted/60 px-3.5 py-3">
                <p className="text-sm font-semibold">{pending.reason}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Denúncia de @{users[pending.reporterUid]?.username ?? pending.reporterUid.slice(0, 6)} · publicação já não disponível
                </p>
                {pending.note && <p className="mt-1.5 text-xs leading-relaxed text-foreground/80">“{pending.note}”</p>}
              </div>
            )}
            <p className="text-sm leading-relaxed text-foreground/80">
              Eliminar esta publicação e marcar a denúncia como resolvida?
            </p>
          </>
        )}
      </ConfirmDeleteDialog>
    </>
  )
}

function TicketsAdmin() {
  const { list } = useList<Ticket>('tickets')
  const { users } = useAllUsers()
  const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt)
  if (!sorted.length) return <p className="text-sm text-muted-foreground">Sem pedidos de suporte.</p>
  return (
    <div className="flex flex-col gap-3">
      {sorted.map((t) => (
        <div key={t.id} className="flex flex-col gap-1.5">
          <p className="px-1 text-xs text-muted-foreground">
            Pedido de @{users[t.uid]?.username ?? t.uid.slice(0, 6)} ({users[t.uid]?.email ?? 'sem email'})
          </p>
          <TicketCard
            ticket={t}
            from="admin"
            extra={
              t.status !== 'closed' && (
                <button
                  type="button"
                  onClick={() => adminSetTicketStatus(t.id, 'closed')}
                  className="self-start text-xs font-semibold text-muted-foreground hover:text-foreground"
                >
                  Fechar pedido
                </button>
              )
            }
          />
        </div>
      ))}
    </div>
  )
}

function SettingsAdmin() {
  const { data: announcement } = useRtdb<Announcement>('settings/announcement')
  const { data: maintenance } = useRtdb<{ id: string; text: string; updatedAt: number }>('settings/maintenance_alert')
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [maintText, setMaintText] = useState('')
  const [maintSaving, setMaintSaving] = useState(false)

  async function saveMaintenance() {
    if (maintSaving) return
    setMaintSaving(true)
    try {
      await adminSetMaintenanceAlert(maintText)
      toast.success(maintText.trim() ? 'Alerta de manutenção enviado a todos.' : 'Alerta de manutenção removido.')
      setMaintText('')
    } catch {
      toast.error('Não foi possível publicar o alerta de manutenção.')
    } finally {
      setMaintSaving(false)
    }
  }

  async function save() {
    setSaving(true)
    try {
      await adminSetAnnouncement(text)
      toast.success(text.trim() ? 'Aviso global publicado.' : 'Aviso global removido.')
      setText('')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
        <div className="flex items-center gap-2">
          <Megaphone className="size-5 text-primary" />
          <h2 className="font-display text-lg font-semibold">Aviso global</h2>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Este aviso aparece no topo do feed de todos os utilizadores até ser removido.
        </p>
        {announcement?.text ? (
          <div className="flex flex-col gap-1.5 rounded-xl bg-primary/[0.07] px-3.5 py-2.5 text-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">Aviso ativo</span>
            <p className="whitespace-pre-line break-words">{announcement.text}</p>
            <span className="text-[11px] text-muted-foreground">Publicado {timeAgo(announcement.updatedAt)}</span>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Nenhum aviso ativo.</p>
        )}
        <label htmlFor="admin-announcement" className="text-xs font-semibold">
          Novo aviso
        </label>
        <textarea
          id="admin-announcement"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          rows={3}
          placeholder="Escreva o aviso que quer mostrar no feed..."
          className="resize-none rounded-xl border bg-muted/40 p-3 text-sm leading-relaxed outline-none focus:border-foreground focus:bg-background"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="h-10 rounded-full bg-foreground px-5 text-sm font-semibold text-background transition hover:bg-foreground/90 disabled:opacity-50"
          >
            {text.trim() ? 'Publicar aviso' : 'Remover aviso'}
          </button>
          <span className="self-center text-[11px] text-muted-foreground">{text.length}/200</span>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
        <div className="flex items-center gap-2">
          <BellRing className="size-5 text-warning" />
          <h2 className="font-display text-lg font-semibold">Alerta de manutenção</h2>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Mostra um diálogo a todos os utilizadores na próxima vez que abrirem a WorldChat. Cada pessoa vê o diálogo uma
          única vez por alerta.
        </p>
        {maintenance?.text ? (
          <div className="flex flex-col gap-1.5 rounded-xl border border-warning/30 bg-warning/[0.07] px-3.5 py-2.5 text-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-warning">Alerta ativo</span>
            <p className="whitespace-pre-line break-words">{maintenance.text}</p>
            <span className="text-[11px] text-muted-foreground">Publicado {timeAgo(maintenance.updatedAt)}</span>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Nenhum alerta ativo.</p>
        )}
        <label htmlFor="admin-maintenance" className="text-xs font-semibold">
          Novo alerta de manutenção
        </label>
        <textarea
          id="admin-maintenance"
          value={maintText}
          onChange={(e) => setMaintText(e.target.value)}
          maxLength={400}
          rows={3}
          placeholder="Ex: Estamos a fazer manutenção. As publicações podem ficar lentas durante alguns minutos."
          className="resize-none rounded-xl border bg-muted/40 p-3 text-sm leading-relaxed outline-none focus:border-foreground focus:bg-background"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={maintSaving}
            onClick={saveMaintenance}
            className="h-10 rounded-full bg-foreground px-5 text-sm font-semibold text-background transition hover:bg-foreground/90 disabled:opacity-50"
          >
            {maintSaving ? 'A enviar...' : maintText.trim() ? 'Enviar alerta a todos' : 'Remover alerta'}
          </button>
          <span className="self-center text-[11px] text-muted-foreground">{maintText.length}/400</span>
        </div>
      </section>

      <section className="flex flex-col gap-2 rounded-2xl border bg-card p-4">
        <div className="flex items-center gap-2">
          <BadgeCheck className="size-5 text-primary" />
          <h2 className="font-display text-lg font-semibold">Contas oficiais verificadas</h2>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Estas contas têm sempre o selo de verificação, sem necessidade de pagamento:
        </p>
        <ul className="flex flex-col gap-1.5 text-sm">
          <li className="flex items-center gap-2">
            <BadgeCheck className="size-4 shrink-0 text-primary" /> {ADMIN_EMAILS.join(', ')} (administrador)
          </li>
          {OFFICIAL_USERNAMES.map((u) => (
            <li key={u} className="flex items-center gap-2">
              <BadgeCheck className="size-4 shrink-0 text-primary" /> @{u} · WorldChat Oficial
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
