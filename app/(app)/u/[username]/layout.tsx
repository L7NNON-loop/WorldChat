import type { Metadata } from 'next'

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params
  let handle = username
  try {
    handle = decodeURIComponent(username)
  } catch {
    /* keep the raw segment */
  }
  return {
    title: `@${handle}`,
    description: `Veja o perfil, publicações, reels e fotos de @${handle} na WorldChat.`,
  }
}

export default function PublicProfileLayout({ children }: { children: React.ReactNode }) {
  return children
}
