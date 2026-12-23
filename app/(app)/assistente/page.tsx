'use client'

import { useRouter } from 'next/navigation'
import { SupportAssistant } from '@/components/eco/support-assistant'
import { goBackOr } from '@/lib/back'

export default function AssistantPage() {
  const router = useRouter()
  return (
    <div className="mx-auto flex h-dvh max-w-2xl flex-col pt-[env(safe-area-inset-top)] md:h-dvh md:border-x md:pt-0">
      <h1 className="sr-only">Assistente WorldChat</h1>
      <div className="min-h-0 flex-1 md:p-3">
        <SupportAssistant fill onClose={() => goBackOr(router, '/')} />
      </div>
    </div>
  )
}
