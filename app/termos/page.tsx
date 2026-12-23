import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { DevCredit } from '@/components/eco/dev-credit'

export const metadata = { title: 'Termos e Condições' }

const SECTIONS = [
  ['Aceitação', 'Ao criar uma conta na WorldChat aceita estes termos. Se não concordar, não utilize a plataforma.'],
  ['Conteúdo', 'É responsável por tudo o que publica. É proibido conteúdo ilegal, violento, sexual explícito, discurso de ódio, spam ou que viole direitos de terceiros. Conteúdo que viole estas regras pode ser removido e a conta suspensa.'],
  ['Programa de ganhos', 'Cada publicação original que atinja 50 visualizações reais rende 10 MT. Visualizações artificiais, contas falsas ou qualquer manipulação resultam no cancelamento dos ganhos e da conta.'],
  ['Saques', 'O saque mínimo é de 30 MT, disponível por M-Pesa (84/85) e e-Mola (86/87/88). O nome do beneficiário deve coincidir com o titular da conta móvel. Os pedidos ficam pendentes até validação pela equipa.'],
  ['Privacidade', 'Guardamos apenas os dados necessários ao funcionamento do serviço e nunca vendemos as suas informações pessoais.'],
  ['Contacto', 'Para questões, escreva para worldchat@supporte.co.mz ou ligue +258 4704470.'],
]

export default function TermsPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-10">
      <Link href="/" className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Voltar</Link>
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-bold text-balance">Termos e Condições</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          As regras para usar a WorldChat, publicar conteúdo, ganhar dinheiro e levantar os seus ganhos.
        </p>
      </header>
      {SECTIONS.map(([t, body], i) => (
        <section key={t} className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold">{i + 1}. {t}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
        </section>
      ))}
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-semibold">{SECTIONS.length + 1}. Pagamentos e reembolsos</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          As compras de verificação e de anúncios por M-Pesa ou e-Mola só são ativadas depois de a equipa confirmar a
          mensagem de transferência. A adulteração de comprovativos pode resultar em advertência, perda de ganhos e fim da
          monetização. Consulte a{' '}
          <Link href="/reembolsos" className="font-semibold text-primary hover:underline">
            Política de Reembolsos
          </Link>
          .
        </p>
      </section>
      <DevCredit className="border-t pt-6" />
    </main>
  )
}
