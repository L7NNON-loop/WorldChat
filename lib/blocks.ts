'use client'

import { useMemo } from 'react'
import { useRtdb } from './hooks'

/**
 * Live list of accounts connected to the user by a block in either direction.
 * `hidden` covers both people the user blocked and people who blocked the user.
 */
export function useBlockedUsers(uid?: string | null) {
  const { data: blocked } = useRtdb<Record<string, number>>(uid ? `blockedByMe/${uid}` : null)
  const { data: blockedBy } = useRtdb<Record<string, number>>(uid ? `blockedByOther/${uid}` : null)
  const hidden = useMemo(
    () => new Set([...Object.keys(blocked ?? {}), ...Object.keys(blockedBy ?? {})]),
    [blocked, blockedBy],
  )
  return { blocked: blocked ?? {}, blockedBy: blockedBy ?? {}, hidden }
}
