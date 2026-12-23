import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'O seu perfil',
  description: 'Veja e edite o seu perfil, publicações, reels e fotos na WorldChat.',
}

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children
}
