'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { CalendarDays, Check, Eye, MapPin, Megaphone, Wallet } from 'lucide-react'
import { boostPost, validateMobileMoney } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import {
  AD_PACKAGES,
  MAX_AD_USD,
  MIN_AD_USD,
  USD_TO_MT,
  adPricing,
  formatCount,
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
  'h-11 w-full rounded-xl border bg-muted/40 px-3 text-sm font-normal outline-none transition placeholder:text-muted-foreground focus:border-primary focus:bg-background'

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
      if (Object.keys(errs).length) return setErrors(errs)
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
      })
      if (order.status === 'active') {
        setPlaced('active')
        toast.success(`Publicação em destaque durante ${order.days} ${order.days === 1 ? 'dia' : 'dias'}!`)
      } else {
        setPlaced('pending')
        toast.success('Pedido de anúncio enviado! Será ativado após a confirmação do pagamento.')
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
          Anúncios <Megaphone className="size-6 text-accent" />
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Turbine as suas publicações para aparecer em destaque no feed, no explorar, nos reels e no perfil. Escolha o
          orçamento em dólares e pague com o saldo da carteira, M-Pesa ou e-Mola.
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
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-7" noValidate>
          {placed && (
            <div
              className={cn(
                'rounded-2xl border px-4 py-3 text-sm',
                placed === 'active' ? 'border-primary/30 bg-primary/[0.06] text-foreground' : 'border-warning/30 bg-warning/[0.06] text-foreground',
              )}
              role="status"
            >
              {placed === 'active'
                ? 'Publicação em destaque! Já aparece com o emblema patrocinado em todos os lugares da WorldChat.'
                : 'Pedido enviado. O anúncio será ativado assim que a equipa confirmar o pagamento.'}
            </div>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="font-display text-lg font-bold">
              <span className="mr-2 font-sans text-sm font-semibold text-muted-foreground">01</span>Escolha a publicação
            </h2>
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
                      active ? 'border-primary ring-2 ring-primary/20' : 'border-transparent opacity-80 hover:opacity-100',
                    )}
                  >
                    <PostThumb post={p} />
                    {active && (
                      <span className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="size-3.5" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-display text-lg font-bold">
              <span className="mr-2 font-sans text-sm font-semibold text-muted-foreground">02</span>Orçamento em dólar
            </h2>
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
                      'flex flex-col gap-1 rounded-2xl border-2 p-3.5 text-left transition',
                      active ? 'border-primary bg-primary/5' : 'border-border hover:border-foreground/30',
                    )}
                  >
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{pkg.label}</span>
                    <span className="font-display text-2xl font-bold leading-none">{formatUSD(info.usd)}</span>
                    <span className="text-xs font-semibold text-primary">{formatMT(info.amountMt)}</span>
                    <span className="text-[11px] leading-snug text-muted-foreground">{pkg.hint}</span>
                  </button>
                )
              })}
            </div>

            <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <label htmlFor="ad-budget" className="text-sm font-semibold">
                  Orçamento personalizado (USD)
                </label>
                <div className="flex items-center gap-2.5">
                  <div className="flex h-11 w-32 shrink-0 items-center rounded-xl border bg-muted/40 px-3 focus-within:border-primary">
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
                    className="min-w-0 flex-1 accent-[var(--primary)]"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Mínimo ${MIN_AD_USD} · máximo ${MAX_AD_USD} · 1 USD = {USD_TO_MT} MT
                </p>
              </div>

              <dl className="grid min-w-0 shrink-0 grid-cols-3 gap-3 sm:gap-5">
                <div>
                  <dt className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <CalendarDays className="size-3.5" /> Duração
                  </dt>
                  <dd className="font-display text-lg font-bold leading-tight">
                    {pricing.days} {pricing.days === 1 ? 'dia' : 'dias'}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Eye className="size-3.5" /> Alcance
                  </dt>
                  <dd className="font-display text-lg font-bold leading-tight">~{formatCount(pricing.reach)}</dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Wallet className="size-3.5" /> Total
                  </dt>
                  <dd className="font-display text-lg font-bold leading-tight">{formatMT(pricing.amountMt)}</dd>
                </div>
              </dl>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-display text-lg font-bold">
              <span className="mr-2 font-sans text-sm font-semibold text-muted-foreground">03</span>Emblema patrocinado
            </h2>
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
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Pré-visualização do emblema</p>
              <AdEmblem
                sponsor={sponsor.trim() || profile.username}
                location={location.trim() || undefined}
                className="self-start"
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                O emblema aparece no topo da publicação no feed, no explorar, nos reels, no perfil e na página da publicação. As
                publicações patrocinadas também sobem para o topo do feed.
              </p>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-display text-lg font-bold">
              <span className="mr-2 font-sans text-sm font-semibold text-muted-foreground">04</span>Pagamento
            </h2>
            <div className="flex flex-col gap-5 rounded-3xl border bg-card p-5">
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/50 px-4 py-3">
                <span className="text-sm font-medium text-muted-foreground">Total do anúncio</span>
                <span className="text-right">
                  <strong className="block font-display text-xl font-bold leading-none">{formatMT(pricing.amountMt)}</strong>
                  <span className="text-xs text-muted-foreground">
                    ≈ {formatUSD(pricing.usd)} · {pricing.days} {pricing.days === 1 ? 'dia' : 'dias'}
                  </span>
                </span>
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
                errors={errors}
              />
              <button
                type="submit"
                disabled={busy}
                className="h-12 rounded-full bg-primary text-sm font-bold text-primary-foreground shadow-lg shadow-primary/20 transition hover:bg-primary/90 active:scale-[0.99] disabled:opacity-50"
              >
                {busy
                  ? 'A processar...'
                  : method === 'wallet'
                    ? `Pagar ${formatMT(pricing.amountMt)} com saldo e turbinar`
                    : `Pagar ${formatMT(pricing.amountMt)} com ${methodLabel} e turbinar`}
              </button>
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
              return (
                <li key={o.id} className="flex items-center gap-3 rounded-2xl border p-3">
                  {post ? (
                    <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                      <PostThumb post={post} />
                    </span>
                  ) : (
                    <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted">
                      <Megaphone className="size-5 text-muted-foreground" />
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
                        : `${timeAgo(o.createdAt)}${
                            o.method === 'wallet' ? '' : ` · ${o.method === 'mpesa' ? 'M-Pesa' : 'e-Mola'} ${o.phone ?? ''}`
                          }`}
                    </p>
                  </div>
                  <OrderPill status={o.status} />
                </li>
              )
            })}
          </ul>
        )}
        <p className="text-xs leading-relaxed text-muted-foreground">
          Precisa de ajuda com um anúncio?{' '}
          <Link href="/suporte" className="font-semibold text-primary hover:underline">
            Fale com o suporte
          </Link>
          .
        </p>
      </section>
    </div>
  )
}
