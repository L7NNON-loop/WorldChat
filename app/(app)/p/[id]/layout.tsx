import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Publicação',
  description: 'Veja a publicação, os comentários e as reações na WorldChat.',
}

export default function PostLayout({ children }: { children: React.ReactNode }) {
  return children
}
