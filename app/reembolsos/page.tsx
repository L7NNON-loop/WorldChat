import Link from 'next/link'
import { ArrowLeft, BadgeCheck, Check, Megaphone, RotateCcw, ShieldAlert } from 'lucide-react'
import { PAYMENT_ACCOUNTS } from '@/lib/constants'

export const metadata = { title: 'Política de Reembolsos' }

const REFUNDABLE = [
  'Pagamento em duplicado da mesma compra.',
  'Valor transferido incorreto ou superior ao pacote escolhido.',
  'Pedido ainda «Em análise» que a equipa não consiga confirmar.',
  'Falha técnica da WorldChat que impeça a ativação do pacote.',
]

const NOT_REFUNDABLE = [
  'Pacote de verificação já ativado no perfil.',
  'Anúncio já ativo ou cujo período de destaque já terminou.',
  'Comprovativo adulterado, repetido ou de outra pessoa.',
  'Incumprimento dos Termos e Condições (conta suspensa ou removida).',
]

const STEPS = [
  'Abra o suporte na WorldChat e escolha o assunto «Pagamento».',
  'Envie o email da conta, o número usado na transferência e a mensagem de confirmação completa.',
  'A equipa responde em até 48 horas úteis com a decisão e o prazo de devolução.',
]

export default function RefundsPage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 px-5 py-10">
      <Link
        href="/"
        className="flex w-fit items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Voltar
      </Link>

      <header className="flex flex-col gap-3">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <RotateCcw className="size-6" aria-hidden />
        </span>
        <h1 className="font-display text-3xl font-bold text-balance">Política de Reembolsos</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Como funcionam as devoluções das compras de verificação e de anúncios (turbinar publicações) pagas por saldo da
          carteira, M-Pesa ou e-Mola.
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2">
        <article className="flex flex-col gap-3 rounded-3xl border bg-card p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold">
            <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Check className="size-4" aria-hidden />
            </span>
            Reembolsável
          </h2>
          <ul className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground">
            {REFUNDABLE.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </article>
        <article className="flex flex-col gap-3 rounded-3xl border bg-card p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold">
            <span className="flex size-7 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <ShieldAlert className="size-4" aria-hidden />
            </span>
            Não reembolsável
          </h2>
          <ul className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground">
            {NOT_REFUNDABLE.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-destructive" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="flex flex-col gap-4 rounded-3xl border bg-card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <BadgeCheck className="size-5 text-primary" aria-hidden /> Como pedir
        </h2>
        <ol className="flex flex-col gap-3">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-3 text-sm leading-relaxed">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-[11px] font-bold text-background">
                {i + 1}
              </span>
              <span className="text-foreground/85">{step}</span>
            </li>
          ))}
        </ol>
        <div className="grid gap-2 rounded-2xl bg-muted/50 p-4 text-xs leading-relaxed text-muted-foreground sm:grid-cols-2">
          <p>
            <strong className="text-foreground">M-Pesa:</strong> {PAYMENT_ACCOUNTS.mpesa.number} ·{' '}
            {PAYMENT_ACCOUNTS.mpesa.holder}
          </p>
          <p>
            <strong className="text-foreground">e-Mola:</strong> {PAYMENT_ACCOUNTS.emola.number} ·{' '}
            {PAYMENT_ACCOUNTS.emola.holder}
          </p>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Os reembolsos aprovados são devolvidos pelo mesmo método de pagamento em até 10 dias úteis (saldo da carteira em
          até 24 horas). A adulteração de mensagens de confirmação pode resultar em advertência ao perfil, perda de ganhos
          e fim da monetização, sem direito a reembolso.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/verificado"
          className="flex items-center gap-3 rounded-2xl border bg-card p-4 transition hover:border-foreground/30"
        >
          <BadgeCheck className="size-5 shrink-0 text-primary" aria-hidden />
          <span>
            <span className="block text-sm font-semibold">Verificação de conta</span>
            <span className="text-xs text-muted-foreground">Pacote mensal de emblema</span>
          </span>
        </Link>
        <Link
          href="/anuncios"
          className="flex items-center gap-3 rounded-2xl border bg-card p-4 transition hover:border-foreground/30"
        >
          <Megaphone className="size-5 shrink-0 text-accent" aria-hidden />
          <span>
            <span className="block text-sm font-semibold">Turbinar publicações</span>
            <span className="text-xs text-muted-foreground">Pacotes de anúncio</span>
          </span>
        </Link>
      </section>

      <p className="text-xs leading-relaxed text-muted-foreground">
        Consulte também os{' '}
        <Link href="/termos" className="font-semibold text-primary hover:underline">
          Termos e Condições
        </Link>
        .
      </p>
    </main>
  )
}
