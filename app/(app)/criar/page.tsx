import type { Metadata } from 'next'
import { ComposeScreen, type ComposeMode } from '@/components/eco/compose-screen'
import { ReelComposeScreen } from '@/components/eco/reel-compose-screen'

export const metadata: Metadata = {
  title: 'Criar',
  description: 'Publique uma foto, um reel, um texto, o seu saldo ou partilhe uma nova história na WorldChat.',
}

export default async function ComposePage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams
  if (tipo === 'reel') return <ReelComposeScreen />
  const mode: ComposeMode = tipo === 'story' ? 'story' : tipo === 'texto' ? 'text' : tipo === 'saldo' ? 'balance' : 'photo'
  return <ComposeScreen mode={mode} />
}
