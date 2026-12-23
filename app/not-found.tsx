import type { Metadata } from 'next'
import { NotFoundView } from '@/components/eco/not-found-view'

export const metadata: Metadata = {
  title: 'Página não encontrada',
  description: 'O endereço que abriu não existe ou foi movido. Volte ao início ou explore a WorldChat.',
}

export default function NotFound() {
  return <NotFoundView />
}
