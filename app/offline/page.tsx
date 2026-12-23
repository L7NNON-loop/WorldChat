import type { Metadata } from 'next'
import { OfflineView } from '@/components/eco/offline-view'

export const metadata: Metadata = {
  title: 'Sem ligação',
  description: 'Não foi possível ligar à WorldChat. Verifique a ligação à internet e tente novamente.',
}

export default function OfflinePage() {
  return <OfflineView />
}
