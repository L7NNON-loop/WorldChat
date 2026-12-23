import type { Metadata } from 'next'
import { AuthForm } from '@/components/eco/auth-form'

export const metadata: Metadata = {
  title: 'Iniciar sessão',
  description: 'Entre na sua conta WorldChat com a palavra-passe ou com o código de acesso rápido.',
}

function safeNext(value: string | string[] | undefined) {
  const raw = typeof value === 'string' ? value : '/'
  return raw.startsWith('/') && !raw.startsWith('//') ? raw.slice(0, 300) : '/'
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string | string[]; next?: string | string[] }>
}) {
  const params = await searchParams
  const invitedBy = typeof params.ref === 'string' ? params.ref.slice(0, 128) : null
  return <AuthForm mode="login" invitedBy={invitedBy} next={safeNext(params.next)} />
}
