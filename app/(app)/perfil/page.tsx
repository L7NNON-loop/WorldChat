'use client'

import { ProfileView } from '@/components/eco/profile-view'
import { useAuth } from '@/lib/auth-context'

export default function MyProfilePage() {
  const { profile } = useAuth()
  if (!profile) return null
  return <ProfileView profile={profile} />
}
