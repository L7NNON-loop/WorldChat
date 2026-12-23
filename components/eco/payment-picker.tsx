'use client'

import { CreditCard, Smartphone, Wallet } from 'lucide-react'
import { formatMT } from '@/lib/constants'
import type { PaymentMethod } from '@/lib/types'
import { cn } from '@/lib/utils'

export function PaymentPicker({
  amountMt,
  available,
  method,
  onMethodChange,
  name,
  phone,
  onName,
  onPhone,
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
  errors?: Record<string, string>
}) {
  const walletOk = available >= amountMt
  const mobile = method === 'mpesa' || method === 'emola'
  const prefixHint = method === 'mpesa' ? 'Começa com 84 ou 85' : 'Começa com 86, 87 ou 88'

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

  return (
    <div className="flex min-w-0 flex-col gap-4">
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
                  'flex min-w-0 flex-col items-start gap-1 rounded-2xl border-2 p-3 text-left transition',
                  selected ? 'border-primary bg-primary/5' : 'border-border hover:border-foreground/30',
                  o.disabled && 'cursor-not-allowed opacity-50',
                )}
              >
                <Icon className={cn('size-5', selected ? 'text-primary' : 'text-muted-foreground')} />
                <span className="text-sm font-bold">{o.label}</span>
                <span className="text-[11px] leading-snug text-muted-foreground">{o.hint}</span>
              </button>
            )
          })}
        </div>
        {errors.method && <p className="text-xs font-medium text-destructive">{errors.method}</p>}
      </fieldset>

      {mobile && (
        <div className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-muted/30 p-4">
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
            Nome do titular
            <input
              value={name}
              onChange={(e) => onName(e.target.value.toUpperCase().replace(/[^A-ZÀ-Ý ]/g, ''))}
              placeholder="EX: JOÃO CARLOS MACUÁCUA"
              autoComplete="name"
              maxLength={60}
              className="h-11 w-full rounded-xl border bg-background px-3 text-sm font-semibold uppercase tracking-wide outline-none focus:border-primary"
            />
            {errors.name ? (
              <span className="text-xs font-medium text-destructive">{errors.name}</span>
            ) : (
              <span className="text-xs font-normal text-muted-foreground">Em letras MAIÚSCULAS, como no registo da conta.</span>
            )}
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
            Número de telefone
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
          <p className="text-xs leading-relaxed text-muted-foreground">
            Depois de confirmar, recebe um pedido de pagamento no número indicado. O serviço é ativado assim que a equipa confirmar o
            pagamento.
          </p>
        </div>
      )}
    </div>
  )
}
