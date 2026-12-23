import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Verificação de segurança',
  description: 'Confirme o código enviado por email para alterar a palavra-passe da sua conta WorldChat.',
}

export default function ResetLayout({ children }: { children: React.ReactNode }) {
  return children
}
