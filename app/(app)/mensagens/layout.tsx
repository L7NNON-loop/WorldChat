import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Mensagens',
  description: 'Converse em privado e em grupo com os seus amigos na WorldChat.',
}

export default function MessagesLayout({ children }: { children: React.ReactNode }) {
  return children
}
