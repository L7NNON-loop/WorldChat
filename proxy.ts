import type { NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'

export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons/|sounds/|images/|.*\\.(?:png|jpg|jpeg|webp|gif|svg|ico|mp3|woff2)$).*)'],
}
