import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Assistente WorldChat',
  description: 'Fale com o Assistente WorldChat: respostas imediatas sobre a conta, carteira, publicações, reels e aplicação.',
}

export default function AssistantLayout({ children }: { children: React.ReactNode }) {
  return children
}
