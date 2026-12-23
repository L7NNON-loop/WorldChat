import type { Metadata } from 'next'
import { AuthForm } from '@/components/eco/auth-form'

export const metadata: Metadata = {
  title: 'Criar conta',
  description: 'Crie a sua conta gratuita na WorldChat e comece a partilhar, conversar e ganhar.',
}

function safeNext(value: string | string[] | undefined) {
  const raw = typeof value === 'string' ? value : '/'
  return raw.startsWith('/') && !raw.startsWith('//') ? raw.slice(0, 300) : '/'
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string | string[]; next?: string | string[] }>
}) {
  const params = await searchParams
  const invitedBy = typeof params.ref === 'string' ? params.ref.slice(0, 128) : null
  return <AuthForm mode="register" invitedBy={invitedBy} next={safeNext(params.next)} />
}
