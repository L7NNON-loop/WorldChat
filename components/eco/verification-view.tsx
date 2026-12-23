'use client'

import { useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Clock,
  FileCheck2,
  ReceiptText,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { purchaseVerification, validateMobileMoney, validatePaymentProof } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import {
  PAYMENT_ACCOUNTS,
  VERIFY_DAYS,
  VERIFY_PRICE_MT,
  accountTypeOf,
  formatCount,
  formatDate,
  formatMT,
  isVerified,
} from '@/lib/constants'
import { useCount, useRtdb, useWalletBalance } from '@/lib/hooks'
import type { IdentityCheck, PaymentMethod, UserProfile, VerificationOrder } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, VerifiedBadge } from './avatar'
import { IdentityCheckPanel } from './identity-check'
import { PaymentPicker } from './payment-picker'

const BENEFITS = [
  'Emblema de verificação no perfil, publicações e comentários',
  'Mais confiança e destaque nas pesquisas e sugestões',
  'Apoio prioritário da equipa WorldChat',
  'Selo visível em todas as conversas e histórias',
]

const STEPS = [
  { title: 'Envie o valor', text: 'Transfira o preço do pacote por M-Pesa ou e-Mola para o número indicado.' },
  { title: 'Cole a confirmação', text: 'Copie a mensagem de confirmação da transferência e cole no formulário.' },
  { title: 'Análise imediata', text: 'O pedido fica «Em análise» no seu perfil até a equipa confirmar o pagamento.' },
]

export function VerificationView() {
  const { user, profile } = useAuth()
  const balance = useWalletBalance(user?.uid)
  const { data: allOrders } = useRtdb<Record<string, VerificationOrder>>('verificationOrders')
  const { data: identityCheck } = useRtdb<IdentityCheck>(user ? `identityChecks/${user.uid}` : null)
  const followers = useCount(user ? `followers/${user.uid}` : null) + (profile?.bonusFollowers ?? 0)
  const friends = useCount(user ? `friends/${user.uid}` : null)
  const following = useCount(user ? `following/${user.uid}` : null)
  const [method, setMethod] = useState<PaymentMethod>('mpesa')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [proof, setProof] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [justSent, setJustSent] = useState(false)

  const myOrders = useMemo(
    () =>
      Object.values(allOrders ?? {})
        .filter((o) => o.uid === user?.uid)
        .sort((a, b) => b.createdAt - a.createdAt),
    [allOrders, user?.uid],
  )

  if (!user || !profile) return null

  const verified = isVerified(profile)
  const pendingOrder = myOrders.find((o) => o.status === 'pending')
  const lastRejected = myOrders.find((o) => o.status === 'rejected')
  const showAnalysis = Boolean(pendingOrder) || justSent

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user || busy) return
    setErrors({})
    if (method !== 'wallet') {
      const errs = validateMobileMoney({ method, name, phone })
      const proofIssue = validatePaymentProof(proof)
      const next = { ...errs, ...(proofIssue ? { proof: proofIssue } : {}) }
      if (Object.keys(next).length) return setErrors(next)
    }
    setBusy(true)
    try {
      const res = await purchaseVerification(user.uid, {
        method,
        available: balance.available,
        name,
        phone,
        paymentProof: proof,
      })
      if (res.status === 'active') {
        toast.success('Conta verificada! O emblema já aparece no seu perfil.')
      } else {
        setJustSent(true)
        toast.success('Mensagem recebida. O seu pedido está em análise.')
      }
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível concluir o pedido.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold">
          Verificação <BadgeCheck className="size-6 text-primary" aria-hidden />
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Destaque a sua conta com o emblema de verificação da WorldChat e ganhe mais confiança em cada publicação.
        </p>
      </header>

      {(!verified || identityCheck) && <IdentityCheckPanel profile={profile} />}

      {verified ? (
        <section className="relative overflow-hidden rounded-3xl bg-foreground p-6 text-background sm:p-8">
          <div className="flex flex-col items-start gap-4">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-background/10">
              <BadgeCheck className="size-8" aria-hidden />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-background/55">Conta verificada</p>
              <h2 className="mt-1.5 font-display text-2xl font-bold leading-tight sm:text-3xl">
                A sua conta está verificada
              </h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-background/75">
                O emblema aparece ao lado de {profile.username} no perfil, nas publicações, nos comentários e nas
                histórias.
                {profile.verifiedUntil ? ` Válida até ${formatDate(profile.verifiedUntil)}.` : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/perfil"
                className="rounded-full bg-background px-5 py-2.5 text-sm font-semibold text-foreground transition hover:bg-background/90"
              >
                Ver o meu perfil
              </Link>
              <Link
                href="/carteira"
                className="rounded-full bg-background/10 px-5 py-2.5 text-sm font-semibold text-background transition hover:bg-background/20"
              >
                Ir para a carteira
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
          <div className="flex min-w-0 flex-col gap-5">
            <section className="overflow-hidden rounded-3xl border bg-card">
              <div className="flex flex-wrap items-end justify-between gap-4 bg-foreground px-5 py-6 text-background sm:px-7">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-background/55">
                    Pacote de verificação
                  </p>
                  <p className="mt-2 flex items-end gap-2">
                    <span className="font-display text-5xl font-bold leading-none tracking-tight">
                      {VERIFY_PRICE_MT} MT
                    </span>
                    <span className="pb-1 text-sm text-background/70">/ {VERIFY_DAYS} dias</span>
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-background/10 px-3 py-1.5 text-xs font-semibold">
                  <Sparkles className="size-3.5" aria-hidden /> Emblema imediato após aprovação
                </span>
              </div>
              <ul className="grid gap-x-6 gap-y-3 px-5 py-5 sm:grid-cols-2 sm:px-7">
                {BENEFITS.map((b) => (
                  <li key={b} className="flex items-start gap-2.5 text-sm leading-snug">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Check className="size-3.5" strokeWidth={3} aria-hidden />
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </section>

            {showAnalysis ? (
              <PendingVerification order={pendingOrder} />
            ) : (
              <form onSubmit={submit} className="flex min-w-0 flex-col gap-5 rounded-3xl border bg-card p-4 sm:p-6" noValidate>
                {lastRejected && <RejectedNotice order={lastRejected} />}
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold leading-tight">Concluir compra</h2>
                    <p className="text-xs text-muted-foreground">Pagamento por carteira, M-Pesa ou e-Mola.</p>
                  </div>
                  <span className="rounded-full border px-3 py-1 text-sm font-bold tabular-nums">
                    {formatMT(VERIFY_PRICE_MT)}
                  </span>
                </div>
                <PaymentPicker
                  amountMt={VERIFY_PRICE_MT}
                  available={balance.available}
                  method={method}
                  onMethodChange={setMethod}
                  name={name}
                  phone={phone}
                  onName={setName}
                  onPhone={setPhone}
                  proof={proof}
                  onProof={setProof}
                  purpose="pacote de verificação"
                  errors={errors}
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="h-12 rounded-full bg-foreground text-sm font-bold text-background shadow-lg transition hover:bg-foreground/90 active:scale-[0.99] disabled:opacity-50"
                >
                  {busy
                    ? 'A processar...'
                    : method === 'wallet'
                      ? `Pagar ${formatMT(VERIFY_PRICE_MT)} com saldo`
                      : `Enviar comprovativo e verificar`}
                </button>
              </form>
            )}

            <p className="px-1 text-xs leading-relaxed text-muted-foreground">
              Ao comprar aceita a{' '}
              <Link href="/reembolsos" className="font-semibold text-primary hover:underline">
                política de reembolsos
              </Link>{' '}
              da WorldChat.
            </p>
          </div>

          <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">
            <VerificationPreview
              profile={profile}
              posts={balance.mine.length}
              followers={followers}
              friends={friends}
              following={following}
            />
            <section className="rounded-3xl border bg-card p-5">
              <h2 className="font-display text-sm font-bold">Como funciona</h2>
              <ol className="mt-3 flex flex-col gap-3">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-[11px] font-bold text-background">
                      {i + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold leading-tight">{s.title}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{s.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      )}
    </div>
  )
}

function PendingVerification({ order }: { order?: VerificationOrder }) {
  const account = order && order.method !== 'wallet' ? PAYMENT_ACCOUNTS[order.method] : null
  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-warning/30 bg-warning/[0.06] p-5 sm:p-6" role="status">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-warning/15 text-warning">
          <Clock className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-widest text-warning">Em análise</p>
          <h2 className="font-display text-xl font-bold leading-tight">Pedido de verificação em análise</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Recebemos o seu comprovativo de {formatMT(order?.amountMt ?? VERIFY_PRICE_MT)}. A equipa está a confirmar a
            transferência; o emblema aparece automaticamente no seu perfil assim que for aprovado.
          </p>
        </div>
      </div>

      {order && (
        <dl className="grid gap-3 rounded-2xl border bg-background/70 p-4 sm:grid-cols-2">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Método</dt>
            <dd className="mt-0.5 text-sm font-semibold">
              {account ? `${account.label} · ${account.number}` : 'Saldo da carteira'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Enviado</dt>
            <dd className="mt-0.5 text-sm font-semibold">{formatDate(order.createdAt)}</dd>
          </div>
          {order.paymentProof && (
            <div className="sm:col-span-2">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <ReceiptText className="size-3.5" aria-hidden /> Mensagem de confirmação
              </dt>
              <dd className="mt-1 whitespace-pre-line break-words rounded-xl bg-muted/60 px-3 py-2.5 text-xs leading-relaxed text-foreground/85">
                {order.paymentProof}
              </dd>
            </div>
          )}
        </dl>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/perfil"
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-foreground px-4 text-sm font-semibold text-background transition hover:bg-foreground/90"
        >
          Ver estado no perfil <ArrowRight className="size-4" aria-hidden />
        </Link>
        <Link
          href="/reembolsos"
          className="inline-flex h-10 items-center rounded-full border bg-background px-4 text-sm font-semibold transition hover:bg-muted"
        >
          Política de reembolsos
        </Link>
      </div>
    </section>
  )
}

function RejectedNotice({ order }: { order: VerificationOrder }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-destructive/30 bg-destructive/[0.06] p-4" role="alert">
      <p className="flex items-center gap-1.5 text-sm font-bold text-destructive">
        <ShieldAlert className="size-4" aria-hidden /> Pedido anterior recusado
      </p>
      <p className="text-sm leading-relaxed text-foreground/85">
        {order.rejectionReason || 'Não foi possível confirmar o pagamento.'}
      </p>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Pode enviar uma nova mensagem de confirmação correta abaixo. Se já pagou, contacte o suporte com o número da
        transferência.
      </p>
    </div>
  )
}

function VerificationPreview({
  profile,
  posts,
  followers,
  friends,
  following,
}: {
  profile: UserProfile
  posts: number
  followers: number
  friends: number
  following: number
}) {
  const isPersonal = accountTypeOf(profile) === 'personal'
  return (
    <div className="overflow-hidden rounded-3xl border bg-card">
      <p className="flex items-center gap-1.5 border-b px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
        <FileCheck2 className="size-3.5" aria-hidden /> Pré-visualização do perfil
      </p>
      <div className="relative h-24 bg-muted">
        {profile.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.cover} alt="" className="size-full object-cover" />
        ) : (
          <div className="post-text-surface size-full" />
        )}
      </div>
      <div className="px-4 pb-5">
        <div className="-mt-9 flex items-end justify-between">
          <span className="rounded-full bg-background p-1">
            <Avatar user={profile} size={72} />
          </span>
        </div>
        <p className="mt-2 flex items-center gap-1.5 font-display text-lg font-bold">
          {profile.username} <VerifiedBadge className="size-4" />
        </p>
        <p className="text-sm font-medium">{profile.name || 'O seu nome'}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {profile.category && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/[0.07] px-3 py-1 text-xs font-semibold leading-none text-primary">
              <Sparkles className="size-3.5" aria-hidden /> {profile.category}
            </span>
          )}
          <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold leading-none')}>
            <ShieldCheck className="size-3.5 text-primary" aria-hidden /> Conta verificada
          </span>
        </div>
        {profile.bio && (
          <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{profile.bio}</p>
        )}
        <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <div>
            <strong className="font-display text-base">{posts}</strong> publicações
          </div>
          <div>
            <strong className="font-display text-base">{formatCount(isPersonal ? friends : followers)}</strong>{' '}
            {isPersonal ? 'amigos' : 'seguidores'}
          </div>
          {!isPersonal && (
            <div>
              <strong className="font-display text-base">{formatCount(following)}</strong> a seguir
            </div>
          )}
        </dl>
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          É assim que as pessoas verão o seu perfil depois da verificação.
        </p>
      </div>
    </div>
  )
}
