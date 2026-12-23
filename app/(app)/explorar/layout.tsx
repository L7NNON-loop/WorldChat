import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Explorar',
  description: 'Descubra pessoas, categorias e as publicações em destaque na WorldChat.',
}

export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return children
}
