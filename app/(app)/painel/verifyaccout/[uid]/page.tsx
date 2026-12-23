import type { Metadata } from 'next'
import { AdminPanel } from '@/components/eco/admin-panel'

export const metadata: Metadata = {
  title: 'Painel de administração',
  description: 'Gestão de utilizadores, saques, publicações e pedidos da WorldChat.',
}

export default async function VerifyAccountPanelPage({ params }: { params: Promise<{ uid: string }> }) {
  const { uid } = await params
  return <AdminPanel uid={uid} />
}
