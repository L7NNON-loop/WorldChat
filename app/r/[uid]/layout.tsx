import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Convite WorldChat',
  description: 'Receba um bónus ao criar a sua conta WorldChat com este convite.',
}

export default function ReferralLayout({ children }: { children: React.ReactNode }) {
  return children
}
