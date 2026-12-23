'use client'

import { useRouter } from 'next/navigation'
import { SupportAssistant } from '@/components/eco/support-assistant'
import { goBackOr } from '@/lib/back'

export default function AssistantPage() {
  const router = useRouter()
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <SupportAssistant onClose={() => goBackOr(router, '/')} />
    </div>
  )
}
