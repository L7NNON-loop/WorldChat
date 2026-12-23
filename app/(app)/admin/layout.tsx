import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Painel de administração',
  description: 'Gestão de utilizadores, saques, publicações e pedidos da WorldChat.',
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children
}
