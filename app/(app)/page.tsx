import type { Metadata } from 'next'
import { Feed } from '@/components/eco/feed'

export const metadata: Metadata = {
  title: 'Início',
  description:
    'Conecte-se com milhões de pessoas: veja publicações, histórias, reels e sugestões de contas na WorldChat.',
}

export default function HomePage() {
  return <Feed />
}
