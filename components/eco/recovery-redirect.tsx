'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

/**
 * Supabase auth links can land on the site root with tokens or an error in the hash
 * (for example when the dashboard Site URL points at "/"). Forward them to /redefinir
 * so recovery tokens are consumed and expired links show a useful message.
 */
export function RecoveryRedirect() {
  const pathname = usePathname()

  useEffect(() => {
    if (pathname === '/redefinir' || !window.location.hash) return
    const hash = new URLSearchParams(window.location.hash.slice(1))
    const authHash =
      hash.has('error_code') ||
      hash.has('error') ||
      hash.has('access_token') ||
      hash.get('type') === 'recovery'
    if (!authHash) return
    window.location.replace(`/redefinir${window.location.search}${window.location.hash}`)
  }, [pathname])

  return null
}
