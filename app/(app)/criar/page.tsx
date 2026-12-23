import type { Metadata } from 'next'
import { ComposeScreen, type ComposeMode } from '@/components/eco/compose-screen'

export const metadata: Metadata = {
  title: 'Criar',
  description: 'Publique uma foto, um texto, o seu saldo ou partilhe uma nova história na WorldChat.',
}

export default async function ComposePage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams
  const mode: ComposeMode =
    tipo === 'story' ? 'story' : tipo === 'texto' ? 'text' : tipo === 'saldo' ? 'balance' : 'photo'
  return <ComposeScreen mode={mode} />
}
