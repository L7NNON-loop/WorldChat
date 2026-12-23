import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Definir nova palavra-passe',
  description: 'Defina uma nova palavra-passe para a sua conta WorldChat.',
}

export default function ResetLayout({ children }: { children: React.ReactNode }) {
  return children
}
