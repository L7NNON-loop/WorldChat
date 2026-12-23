'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Check, Copy, CreditCard, ShieldAlert, Smartphone, Wallet } from 'lucide-react'
import {
  MIN_PAYMENT_PROOF_LENGTH,
  PAYMENT_ACCOUNTS,
  PAYMENT_PROOF_WARNING,
  formatMT,
} from '@/lib/constants'
import type { PaymentMethod } from '@/lib/types'
import { cn } from '@/lib/utils'

const inputCls =
  'h-11 w-full rounded-xl border bg-background px-3 text-sm font-semibold outline-none transition placeholder:font-normal placeholder:text-muted-foreground focus:border-primary'

export function PaymentPicker({
  amountMt,
  available,
  method,
  onMethodChange,
  name,
  phone,
  onName,
  onPhone,
  proof,
  onProof,
  purpose = 'pacote',
  errors = {},
}: {
  amountMt: number
  available: number
  method: PaymentMethod
  onMethodChange: (m: PaymentMethod) => void
  name: string
  phone: string
  onName: (v: string) => void
  onPhone: (v: string) => void
  proof: string
  onProof: (v: string) => void
  purpose?: string
  errors?: Record<string, string>
}) {
  const walletOk = available >= amountMt
  const mobile = method === 'mpesa' || method === 'emola'
  const account = mobile ? PAYMENT_ACCOUNTS[method] : null
  const prefixHint = method === 'mpesa' ? 'Começa com 84 ou 85' : 'Começa com 86, 87 ou 88'
  const [copied, setCopied] = useState(false)
  const proofLength = proof.trim().length

  const options: { id: PaymentMethod; label: string; hint: string; icon: typeof Wallet; disabled?: boolean }[] = [
    {
      id: 'wallet',
      label: 'Saldo da carteira',
      hint: walletOk ? `Disponível: ${formatMT(available)}` : `Saldo insuficiente (${formatMT(available)})`,
      icon: Wallet,
      disabled: !walletOk,
    },
    { id: 'mpesa', label: 'M-Pesa', hint: 'Vodacom · 84 / 85', icon: Smartphone },
    { id: 'emola', label: 'e-Mola', hint: 'Movitel · 86 / 87 / 88', icon: CreditCard },
  ]

  async function copyNumber() {
    if (!account) return
    try {
      await navigator.clipboard?.writeText(account.number)
      setCopied(true)
      toast.success('Número copiado.')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Não foi possível copiar o número.')
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Forma de pagamento</legend>
        <div className="grid min-w-0 gap-2 sm:grid-cols-3">
          {options.map((o) => {
            const Icon = o.icon
            const selected = method === o.id
            return (
              <button
                key={o.id}
                type="button"
                disabled={o.disabled}
                aria-pressed={selected}
                onClick={() => onMethodChange(o.id)}
                className={cn(
                  'group flex min-w-0 items-center gap-3 rounded-2xl border p-3 text-left transition',
                  selected ? 'border-foreground bg-foreground text-background' : 'border-border bg-card hover:border-foreground/40',
                  o.disabled && 'cursor-not-allowed opacity-45',
                )}
              >
                <span
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-xl transition',
                    selected ? 'bg-background/15 text-background' : 'bg-muted text-foreground',
                  )}
                >
                  <Icon className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold leading-tight">{o.label}</span>
                  <span
                    className={cn(
                      'block truncate text-[11px] leading-snug',
                      selected ? 'text-background/70' : 'text-muted-foreground',
                    )}
                  >
                    {o.hint}
                  </span>
                </span>
                {selected && <Check className="size-4 shrink-0" aria-hidden />}
              </button>
            )
          })}
        </div>
        {errors.method && <p className="text-xs font-medium text-destructive">{errors.method}</p>}
      </fieldset>

      {mobile && account && (
        <div className="flex min-w-0 flex-col gap-5">
          <section className="flex flex-col gap-3 rounded-2xl border bg-muted/30 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  Passo 1 · Enviar {formatMT(amountMt)}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Transfira pelo {account.label} para o número abaixo e guarde a mensagem de confirmação.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {account.label} · {account.holder}
                </p>
                <p className="font-mono text-2xl font-bold tracking-wide tabular-nums">{account.number}</p>
              </div>
              <button
                type="button"
                onClick={copyNumber}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border bg-background px-3.5 text-xs font-semibold transition hover:bg-muted active:scale-95"
              >
                {copied ? <Check className="size-3.5 text-primary" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                {copied ? 'Copiado' : 'Copiar número'}
              </button>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Passo 2 · Os seus dados</p>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
                O seu nome completo
                <input
                  value={name}
                  onChange={(e) => onName(e.target.value.toUpperCase().replace(/[^A-ZÀ-Ý ]/g, ''))}
                  placeholder="EX: JOÃO CARLOS MACUÁCUA"
                  autoComplete="name"
                  maxLength={60}
                  className={cn(inputCls, 'uppercase tracking-wide')}
                />
                {errors.name ? (
                  <span className="text-xs font-medium text-destructive">{errors.name}</span>
                ) : (
                  <span className="text-xs font-normal text-muted-foreground">Em MAIÚSCULAS, como na conta {account.label}.</span>
                )}
              </label>
              <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
                O seu número de telefone
                <div className="flex h-11 w-full min-w-0 items-center rounded-xl border bg-background focus-within:border-primary">
                  <span className="shrink-0 border-r px-3 text-sm font-semibold text-muted-foreground">+258</span>
                  <input
                    value={phone}
                    onChange={(e) => onPhone(e.target.value.replace(/\D/g, '').slice(0, 9))}
                    inputMode="numeric"
                    placeholder={method === 'emola' ? '86 123 4567' : '84 123 4567'}
                    autoComplete="tel-national"
                    className="h-full w-full min-w-0 flex-1 bg-transparent px-3 text-sm font-semibold tracking-wider outline-none"
                  />
                  <span className="shrink-0 px-3 text-xs text-muted-foreground">{phone.length}/9</span>
                </div>
                {errors.phone ? (
                  <span className="text-xs font-medium text-destructive">{errors.phone}</span>
                ) : (
                  <span className="text-xs font-normal text-muted-foreground">{prefixHint}</span>
                )}
              </label>
            </div>
          </section>

          <section className="flex flex-col gap-2.5">
            <label htmlFor="payment-proof" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              Passo 3 · Mensagem de confirmação
            </label>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Já fez a transferência do {purpose}? Cole aqui a mensagem de confirmação que recebeu do {account.label}. O
              sistema analisa de imediato.
            </p>
            <textarea
              id="payment-proof"
              value={proof}
              onChange={(e) => onProof(e.target.value.slice(0, 2000))}
              rows={4}
              placeholder={`Ex: ${account.label}: Transferiu ${formatMT(amountMt)} para ${account.number} (${account.holder}) com sucesso. Código 1234567890...`}
              className="w-full resize-y rounded-xl border bg-background px-3.5 py-3 text-sm leading-relaxed outline-none transition placeholder:text-muted-foreground focus:border-primary"
              aria-invalid={Boolean(errors.proof)}
              aria-describedby="payment-proof-help"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              {errors.proof ? (
                <p className="text-xs font-medium text-destructive">{errors.proof}</p>
              ) : (
                <p id="payment-proof-help" className="text-xs text-muted-foreground">
                  Mínimo {MIN_PAYMENT_PROOF_LENGTH} caracteres, com o valor e o código da transferência.
                </p>
              )}
              <span
                className={cn(
                  'text-[11px] font-semibold tabular-nums',
                  proofLength >= MIN_PAYMENT_PROOF_LENGTH ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                {proofLength}/{MIN_PAYMENT_PROOF_LENGTH}
              </span>
            </div>
            <p className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/[0.06] px-3.5 py-3 text-xs font-medium leading-relaxed text-destructive">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{PAYMENT_PROOF_WARNING}</span>
            </p>
          </section>
        </div>
      )}

      {method === 'wallet' && (
        <p className="rounded-2xl border bg-muted/30 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          O valor é debitado imediatamente do seu saldo disponível. Ativação imediata.
        </p>
      )}
    </div>
  )
}
