import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Notificações',
  description: 'Mensagens, reações, comentários, menções e novos seguidores na sua conta WorldChat.',
}

export default function NotificationsLayout({ children }: { children: React.ReactNode }) {
  return children
}
