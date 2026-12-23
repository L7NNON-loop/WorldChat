import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'WorldAI · Assistente verificada',
  description: 'Fale com a WorldAI, a assistente verificada da WorldChat: respostas sobre a conta, carteira, reels, cálculos e qualquer outra pergunta.',
}

export default function AssistantLayout({ children }: { children: React.ReactNode }) {
  return children
}
