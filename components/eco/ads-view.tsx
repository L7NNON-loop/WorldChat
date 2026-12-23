'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  Eye,
  MapPin,
  Megaphone,
  ReceiptText,
  ShieldAlert,
  Wallet,
} from 'lucide-react'
import { boostPost, validateMobileMoney, validatePaymentProof } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import {
  AD_PACKAGES,
  MAX_AD_USD,
  MIN_AD_USD,
  PAYMENT_ACCOUNTS,
  USD_TO_MT,
  adPricing,
  formatCount,
  formatDate,
  formatMT,
  formatUSD,
  timeAgo,
} from '@/lib/constants'
import { usePosts, useRtdb, useWalletBalance } from '@/lib/hooks'
import type { AdOrder, PaymentMethod } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useComposer } from './app-shell'
import { EmptyState } from './modal'
import { OrderPill } from './order-pill'
import { PaymentPicker } from './payment-picker'
import { AdEmblem } from './post-card'
import { PostThumb } from './post-thumb'

const DAY_MS = 24 * 60 * 60 * 1000
const inputCls =
  'h-11 w-full rounded-xl border bg-background px-3 text-sm font-normal outline-none transition placeholder:text-muted-foreground focus:border-primary'

function StepTitle({ step, title, hint }: { step: string; title: string; hint?: string }) {
  return (
    <div className="flex items-baseline gap-2.5">
      <span className="flex size-6 shrink-0 translate-y-0.5 items-center justify-center rounded-full bg-foreground text-[11px] font-bold text-background">
        {step}
      </span>
      <div className="min-w-0">
        <h2 className="font-display text-lg font-bold leading-tight">{title}</h2>
        {hint && <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
      </div>
    </div>
  )
}

export function AdsView() {
  const { user, profile } = useAuth()
  const { posts } = usePosts()
  const balance = useWalletBalance(user?.uid)
  const { data: allOrders } = useRtdb<Record<string, AdOrder>>('adOrders')
  const openComposer = useComposer()

  const [selectedPostId, setSelectedPostId] = useState('')
  const [budgetUsd, setBudgetUsd] = useState('3')
  const [sponsor, setSponsor] = useState(profile?.name ?? '')
  const [location, setLocation] = useState(profile?.city ?? '')
  const [method, setMethod] = useState<PaymentMethod>('mpesa')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [proof, setProof] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [placed, setPlaced] = useState<'active' | 'pending' | null>(null)

  const myPosts = useMemo(() => posts.filter((p) => p.uid === user?.uid), [posts, user?.uid])

  useEffect(() => {
    const fromQuery = new URLSearchParams(window.location.search).get('post')
    if (fromQuery) setSelectedPostId(fromQuery)
  }, [])

  useEffect(() => {
    if (!myPosts.length) return
    if (!selectedPostId || !myPosts.some((p) => p.id === selectedPostId)) setSelectedPostId(myPosts[0].id)
  }, [myPosts, selectedPostId])

  const orders = useMemo(
    () =>
      Object.values(allOrders ?? {})
        .filter((o) => o.uid === user?.uid)
        .sort((a, b) => b.createdAt - a.createdAt),
    [allOrders, user?.uid],
  )

  if (!user || !profile) return null

  const selectedPost = myPosts.find((p) => p.id === selectedPostId) ?? null
  const parsed = Number(budgetUsd.replace(',', '.'))
  const validBudget = Number.isFinite(parsed) && parsed > 0
  const clamped = validBudget ? Math.min(MAX_AD_USD, Math.max(MIN_AD_USD, parsed)) : MIN_AD_USD
  const pricing = adPricing(clamped)
  const methodLabel = method === 'mpesa' ? 'M-Pesa' : method === 'emola' ? 'e-Mola' : 'saldo'

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setErrors({})
    if (!selectedPost) return toast.error('Escolha uma publicação para turbinar.')
    if (!validBudget || parsed < MIN_AD_USD || parsed > MAX_AD_USD)
      return toast.error(`O orçamento deve estar entre $${MIN_AD_USD} e $${MAX_AD_USD}.`)
    if (method !== 'wallet') {
      const errs = validateMobileMoney({ method, name, phone })
      const proofIssue = validatePaymentProof(proof)
      const next = { ...errs, ...(proofIssue ? { proof: proofIssue } : {}) }
      if (Object.keys(next).length) return setErrors(next)
    }
    setBusy(true)
    try {
      const order = await boostPost(user!.uid, selectedPost.id, {
        budgetUsd: parsed,
        sponsor,
        location,
        method,
        available: balance.available,
        name,
        phone,
        paymentProof: proof,
      })
      if (order.status === 'active') {
        setPlaced('active')
        toast.success(`Publicação em destaque durante ${order.days} ${order.days === 1 ? 'dia' : 'dias'}!`)
      } else {
        setPlaced('pending')
        setProof('')
        toast.success('Comprovativo recebido! O anúncio fica em análise até confirmarmos o pagamento.')
      }
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível criar o anúncio.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold">
          Turbinar publicações <Megaphone className="size-6 text-accent" aria-hidden />
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Coloque as suas publicações no topo do feed, no explorar, nos reels e no perfil. Escolha o orçamento e pague
          com o saldo da carteira, M-Pesa ou e-Mola.
        </p>
      </header>

      {myPosts.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="size-8" strokeWidth={1.5} />}
          title="Ainda não tem publicações"
          text="Publique primeiro algo que queira promover. Depois pode turbinar essa publicação aqui."
          action={
            <button
              onClick={() => openComposer('post')}
              className="rounded-full bg-foreground px-5 py-2.5 text-sm font-semibold text-background transition hover:bg-foreground/90"
            >
              Criar publicação
            </button>
          }
        />
      ) : (
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-8" noValidate>
          {placed && (
            <div
              className={cn(
                'flex items-start gap-3 rounded-2xl border p-4 text-sm',
                placed === 'active' ? 'border-primary/30 bg-primary/[0.06]' : 'border-warning/30 bg-warning/[0.06]',
              )}
              role="status"
            >
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-xl',
                  placed === 'active' ? 'bg-primary/10 text-primary' : 'bg-warning/15 text-warning',
                )}
              >
                {placed === 'active' ? <Check className="size-4" aria-hidden /> : <Clock className="size-4" aria-hidden />}
              </span>
              <div className="min-w-0">
                <p className="font-bold">{placed === 'active' ? 'Publicação em destaque' : 'Anúncio em análise'}</p>
                <p className="mt-0.5 leading-relaxed text-muted-foreground">
                  {placed === 'active'
                    ? 'Já aparece com o emblema patrocinado em todos os lugares da WorldChat.'
                    : 'O anúncio será ativado assim que a equipa confirmar o pagamento. Pode acompanhar o estado em «Os meus anúncios».'}
                </p>
              </div>
            </div>
          )}

          <section className="flex flex-col gap-3">
            <StepTitle step="1" title="Escolha a publicação" hint="Toque numa miniatura para selecionar." />
            <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
              {myPosts.map((p) => {
                const active = selectedPostId === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    aria-label={p.caption ? `Selecionar publicação: ${p.caption.slice(0, 50)}` : 'Selecionar publicação'}
                    onClick={() => setSelectedPostId(p.id)}
                    className={cn(
                      'relative aspect-square w-24 shrink-0 overflow-hidden rounded-2xl border-2 bg-muted transition',
                      active ? 'border-foreground ring-2 ring-foreground/15' : 'border-transparent opacity-75 hover:opacity-100',
                    )}
                  >
                    <PostThumb post={p} />
                    {active && (
                      <span className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background">
                        <Check className="size-3.5" strokeWidth={3} aria-hidden />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <StepTitle step="2" title="Orçamento em dólar" hint="Mais orçamento significa mais dias de destaque e mais alcance." />
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {AD_PACKAGES.map((pkg) => {
                const info = adPricing(pkg.usd)
                const active = Math.abs(clamped - pkg.usd) < 0.001 && validBudget
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBudgetUsd(String(pkg.usd))}
                    className={cn(
                      'relative flex flex-col items-start gap-1 rounded-2xl border p-4 text-left transition',
                      active ? 'border-foreground bg-foreground text-background' : 'bg-card hover:border-foreground/40',
                    )}
                  >
                    <span
                      className={cn(
                        'text-[10px] font-bold uppercase tracking-widest',
                        active ? 'text-background/60' : 'text-muted-foreground',
                      )}
                    >
                      {pkg.label}
                    </span>
                    <span className="font-display text-2xl font-bold leading-none">{formatUSD(info.usd)}</span>
                    <span className={cn('text-xs font-semibold', active ? 'text-background/80' : 'text-primary')}>
                      {formatMT(info.amountMt)}
                    </span>
                    <span
                      className={cn(
                        'text-[11px] leading-snug',
                        active ? 'text-background/65' : 'text-muted-foreground',
                      )}
                    >
                      {pkg.hint}
                    </span>
                    {active && (
                      <span className="absolute right-2.5 top-2.5 flex size-4 items-center justify-center rounded-full bg-background text-foreground">
                        <Check className="size-2.5" strokeWidth={3} aria-hidden />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            <div className="flex flex-col gap-5 rounded-2xl border bg-card p-4 sm:p-5">
              <div className="flex min-w-0 flex-col gap-2">
                <label htmlFor="ad-budget" className="text-sm font-semibold">
                  Orçamento personalizado (USD)
                </label>
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-28 shrink-0 items-center rounded-xl border bg-background px-3 focus-within:border-primary">
                    <span className="text-sm font-bold text-muted-foreground">$</span>
                    <input
                      id="ad-budget"
                      type="number"
                      inputMode="decimal"
                      min={MIN_AD_USD}
                      max={MAX_AD_USD}
                      step={1}
                      value={budgetUsd}
                      onChange={(e) => setBudgetUsd(e.target.value)}
                      onBlur={() => setBudgetUsd(String(clamped))}
                      className="h-full w-full min-w-0 bg-transparent px-2 text-sm font-semibold outline-none"
                    />
                  </div>
                  <input
                    type="range"
                    aria-label="Ajustar orçamento em dólares"
                    min={MIN_AD_USD}
                    max={50}
                    step={1}
                    value={Math.min(50, clamped)}
                    onChange={(e) => setBudgetUsd(e.target.value)}
                    className="min-w-0 flex-1 accent-[var(--foreground)]"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Mínimo ${MIN_AD_USD} · máximo ${MAX_AD_USD} · 1 USD = {USD_TO_MT} MT
                </p>
              </div>

              <dl className="grid min-w-0 grid-cols-3 gap-3 border-t pt-4">
                <div>
                  <dt className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <CalendarDays className="size-3.5" aria-hidden /> Duração
                  </dt>
                  <dd className="mt-0.5 font-display text-xl font-bold leading-tight">
                    {pricing.days} {pricing.days === 1 ? 'dia' : 'dias'}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Eye className="size-3.5" aria-hidden /> Alcance
                  </dt>
                  <dd className="mt-0.5 font-display text-xl font-bold leading-tight">~{formatCount(pricing.reach)}</dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Wallet className="size-3.5" aria-hidden /> Total
                  </dt>
                  <dd className="mt-0.5 font-display text-xl font-bold leading-tight">{formatMT(pricing.amountMt)}</dd>
                </div>
              </dl>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <StepTitle step="3" title="Emblema patrocinado" hint="É isto que as pessoas veem no topo da publicação." />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                Quem patrocina?
                <input
                  value={sponsor}
                  onChange={(e) => setSponsor(e.target.value)}
                  maxLength={40}
                  placeholder="Nome da marca ou pessoa"
                  className={inputCls}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                Localização do anúncio
                <span className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    maxLength={60}
                    placeholder="Ex: Maputo"
                    className={cn(inputCls, 'pl-9')}
                  />
                </span>
              </label>
            </div>
            <div className="flex flex-col gap-2 rounded-2xl border bg-muted/30 p-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Pré-visualização</p>
              <AdEmblem
                sponsor={sponsor.trim() || profile.username}
                location={location.trim() || undefined}
                className="self-start"
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                O emblema aparece no topo da publicação no feed, no explorar, nos reels, no perfil e na página da
                publicação. As publicações patrocinadas também sobem para o topo do feed.
              </p>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <StepTitle step="4" title="Pagamento" hint="Escolha como pagar e envie o comprovativo quando aplicável." />
            <div className="flex flex-col gap-5 rounded-3xl border bg-card p-4 sm:p-6">
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/50 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold">Total do anúncio</p>
                  <p className="text-xs text-muted-foreground">
                    {formatUSD(pricing.usd)} · {pricing.days} {pricing.days === 1 ? 'dia' : 'dias'} de destaque
                  </p>
                </div>
                <strong className="font-display text-2xl font-bold leading-none tabular-nums">
                  {formatMT(pricing.amountMt)}
                </strong>
              </div>
              <PaymentPicker
                amountMt={pricing.amountMt}
                available={balance.available}
                method={method}
                onMethodChange={setMethod}
                name={name}
                phone={phone}
                onName={setName}
                onPhone={setPhone}
                proof={proof}
                onProof={setProof}
                purpose="pacote de anúncio"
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
                    ? `Pagar ${formatMT(pricing.amountMt)} com saldo e turbinar`
                    : `Enviar comprovativo e turbinar`}
              </button>
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                Pagamentos por {method === 'wallet' ? 'saldo' : methodLabel} ficam sujeitos a confirmação. Consulte a{' '}
                <Link href="/reembolsos" className="font-semibold text-primary hover:underline">
                  política de reembolsos
                </Link>
                .
              </p>
            </div>
          </section>
        </form>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-bold">Os meus anúncios</h2>
        {orders.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">
            Ainda não criou anúncios. Escolha uma publicação e um orçamento para começar.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {orders.map((o) => {
              const post = myPosts.find((p) => p.id === o.postId)
              const finished = o.status === 'active' && o.expiresAt ? o.expiresAt <= Date.now() : false
              const daysLeft = o.expiresAt ? Math.max(0, Math.ceil((o.expiresAt - Date.now()) / DAY_MS)) : 0
              const account = o.method !== 'wallet' ? PAYMENT_ACCOUNTS[o.method] : null
              return (
                <li key={o.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-3.5">
                  <div className="flex items-center gap-3">
                    {post ? (
                      <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                        <PostThumb post={post} />
                      </span>
                    ) : (
                      <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted">
                        <Megaphone className="size-5 text-muted-foreground" aria-hidden />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{o.sponsor}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatUSD(o.budgetUsd)} · {formatMT(o.amountMt)} · {o.days} {o.days === 1 ? 'dia' : 'dias'}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {o.status === 'active'
                          ? finished
                            ? 'Destaque terminado'
                            : `Termina em ${daysLeft} ${daysLeft === 1 ? 'dia' : 'dias'}`
                          : o.status === 'pending'
                            ? `Em análise ${timeAgo(o.createdAt)}${account ? ` · ${account.label} ${o.phone ?? ''}` : ''}`
                            : `Recusado ${timeAgo(o.processedAt ?? o.createdAt)}`}
                      </p>
                    </div>
                    <OrderPill status={o.status} />
                  </div>
                  {o.status === 'pending' && o.paymentProof && (
                    <p className="flex items-start gap-2 rounded-xl bg-muted/50 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                      <ReceiptText className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      <span className="line-clamp-2 break-words">{o.paymentProof}</span>
                    </p>
                  )}
                  {o.status === 'rejected' && (
                    <p className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/[0.06] px-3 py-2 text-[11px] leading-relaxed text-destructive">
                      <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      <span>{o.rejectionReason || 'Pagamento não confirmado. Pode enviar um novo pedido.'}</span>
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-relaxed text-muted-foreground">
          <span>Precisa de ajuda com um anúncio?</span>
          <Link href="/suporte" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
            Fale com o suporte <ArrowRight className="size-3" aria-hidden />
          </Link>
          <span className="text-muted-foreground/60">·</span>
          <span>{orders[0] ? `Último pedido em ${formatDate(orders[0].createdAt)}` : 'Sem pedidos ainda'}</span>
        </p>
      </section>
    </div>
  )
}
