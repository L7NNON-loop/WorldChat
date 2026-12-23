'use client'

import { use } from 'react'
import { UserX } from 'lucide-react'
import { ProfileView } from '@/components/eco/profile-view'
import { EmptyState, Processing } from '@/components/eco/modal'
import { usernameKey } from '@/lib/api'
import { useRtdb, useUser } from '@/lib/hooks'

export default function UserPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = use(params)
  const { data: uid, loading } = useRtdb<string>(`usernames/${usernameKey(decodeURIComponent(username))}`)
  const { user, loading: userLoading } = useUser(uid)
  if (loading || (uid && userLoading)) return <Processing label="A carregar perfil..." />
  if (!user) return <EmptyState icon={<UserX className="size-8" />} title="Utilizador não encontrado" text="Esta conta pode ter sido removida ou o link está incorreto." />
  return <ProfileView profile={user} />
}
