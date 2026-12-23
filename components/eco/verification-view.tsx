'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { BadgeCheck, Check, Clock, Sparkles } from 'lucide-react'
import { purchaseVerification, validateMobileMoney } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { VERIFY_PRICE_MT, accountTypeOf, formatCount, formatDate, formatMT, isVerified } from '@/lib/constants'
import { useCount, useRtdb, useWalletBalance } from '@/lib/hooks'
import type { IdentityCheck, PaymentMethod, UserProfile, VerificationOrder } from '@/lib/types'
import { Avatar, VerifiedBadge } from './avatar'
import { IdentityCheckPanel } from './identity-check'
import { PaymentPicker } from './payment-picker'

const BENEFITS = [
  'Emblema de verificação no perfil, publicações e comentários',
  'Mais confiança e destaque nas pesquisas e sugestões',
  'Apoio prioritário da equipa WorldChat',
  'Selo visível em todas as conversas e histórias',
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
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [justSent, setJustSent] = useState(false)

  if (!user || !profile) return null

  const verified = isVerified(profile)
  const pendingOrder = Object.values(allOrders ?? {})
    .filter((o) => o.uid === user.uid && o.status === 'pending')
    .sort((a, b) => b.createdAt - a.createdAt)[0]

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user || busy) return
    setErrors({})
    if (method !== 'wallet') {
      const errs = validateMobileMoney({ method, name, phone })
      if (Object.keys(errs).length) return setErrors(errs)
    }
    setBusy(true)
    try {
      const res = await purchaseVerification(user.uid, { method, available: balance.available, name, phone })
      if (res.status === 'active') {
        toast.success('Conta verificada! O emblema já aparece no seu perfil.')
      } else {
        setJustSent(true)
        toast.success('Pedido enviado! Vamos confirmar o pagamento e ativar a verificação.')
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
          Verificação <BadgeCheck className="size-6 text-primary" />
        </h1>
        <p className="text-sm text-muted-foreground">
          Destaque a sua conta com um emblema de verificação e ganhe mais confiança na WorldChat.
        </p>
      </header>

      {(!verified || identityCheck) && <IdentityCheckPanel profile={profile} />}

      {verified ? (
        <section className="flex flex-col items-start gap-4 overflow-hidden rounded-3xl brand-gradient p-6 text-primary-foreground shadow-xl shadow-primary/20 sm:p-8">
          <span className="flex size-16 items-center justify-center rounded-full bg-background/20">
            <BadgeCheck className="size-9" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold">A sua conta está verificada</h2>
            <p className="mt-1 max-w-lg text-sm leading-relaxed opacity-90">
              O emblema aparece ao lado de {profile.username} no perfil, nas publicações, nos comentários e nas histórias.
              {profile.verifiedUntil ? ` Válida até ${formatDate(profile.verifiedUntil)}.` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/perfil" className="rounded-full bg-background px-5 py-2.5 text-sm font-semibold text-foreground transition hover:bg-background/90">
              Ver o meu perfil
            </Link>
            <Link href="/carteira" className="rounded-full bg-background/20 px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-background/30">
              Ir para a carteira
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
          <div className="flex min-w-0 flex-col gap-5">
            <section className="flex min-w-0 flex-col gap-4 rounded-3xl bg-foreground p-5 text-background sm:p-7">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-background/60">Verificação WorldChat</p>
                <p className="mt-2 flex items-end gap-2">
                  <span className="font-display text-5xl font-bold leading-none tracking-tight">{VERIFY_PRICE_MT} MT</span>
                  <span className="pb-1 text-sm text-background/70">/ primeiro mês</span>
                </p>
                <p className="mt-2 text-sm leading-relaxed text-background/75">
                  Pagamento único do primeiro mês. A renovação mensal custa {VERIFY_PRICE_MT} MT e pode cancelar quando quiser.
                </p>
              </div>
              <ul className="flex flex-col gap-2.5 text-sm">
                {BENEFITS.map((b) => (
                  <li key={b} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                    <span className="leading-snug">{b}</span>
                  </li>
                ))}
              </ul>
            </section>

            {pendingOrder || justSent ? (
              <section className="flex flex-col items-start gap-3 rounded-3xl border border-warning/30 bg-warning/[0.06] p-5">
                <span className="flex size-12 items-center justify-center rounded-full bg-warning/15 text-warning">
                  <Clock className="size-6" />
                </span>
                <h2 className="font-display text-lg font-bold">Pedido de verificação em análise</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Recebemos o seu pedido de verificação no valor de {formatMT(VERIFY_PRICE_MT)}. Assim que a equipa confirmar o
                  pagamento, o emblema aparece automaticamente no seu perfil.
                </p>
                <Link href="/carteira" className="text-sm font-semibold text-primary hover:underline">
                  Ver carteira
                </Link>
              </section>
            ) : (
              <form onSubmit={submit} className="flex min-w-0 flex-col gap-5 rounded-3xl border bg-card p-4 sm:p-5" noValidate>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold">Concluir compra</h2>
                  <span className="rounded-full bg-muted px-3 py-1 text-sm font-bold">{formatMT(VERIFY_PRICE_MT)}</span>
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
                      ? `Pagar ${formatMT(VERIFY_PRICE_MT)} com saldo`
                      : `Pagar ${formatMT(VERIFY_PRICE_MT)} com ${method === 'mpesa' ? 'M-Pesa' : 'e-Mola'}`}
                </button>
              </form>
            )}
          </div>

          <aside className="flex min-w-0 flex-col gap-3">
            <VerificationPreview
              profile={profile}
              posts={balance.mine.length}
              followers={followers}
              friends={friends}
              following={following}
            />
          </aside>
        </div>
      )}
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
    <div className="overflow-hidden rounded-3xl border bg-card shadow-sm lg:sticky lg:top-6">
      <p className="border-b px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
        Pré-visualização do perfil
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
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-semibold leading-none">
            <BadgeCheck className="size-3.5 text-primary" aria-hidden /> Conta verificada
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
