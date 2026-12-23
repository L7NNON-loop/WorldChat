import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Convite para grupo',
  description: 'Junte-se a um grupo na WorldChat e converse com os seus amigos.',
}

export default function GroupInviteLayout({ children }: { children: React.ReactNode }) {
  return children
}
