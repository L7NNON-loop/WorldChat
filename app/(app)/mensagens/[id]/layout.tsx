import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Conversa',
  description: 'Conversa privada ou em grupo na WorldChat.',
}

export default function ConversationLayout({ children }: { children: React.ReactNode }) {
  return children
}
