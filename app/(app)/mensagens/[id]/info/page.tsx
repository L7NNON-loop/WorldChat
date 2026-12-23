'use client'

import { use } from 'react'
import { GroupInfoView } from '@/components/eco/chat/group-info'

export default function GroupInfoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return <GroupInfoView chatId={id} />
}
