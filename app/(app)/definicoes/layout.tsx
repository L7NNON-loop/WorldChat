import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Definições',
  description: 'Gerir o perfil, a aparência, a segurança e a conta WorldChat.',
}

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return children
}
