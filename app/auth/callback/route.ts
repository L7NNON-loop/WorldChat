import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get('code')
  const requested = searchParams.get('next') ?? '/'
  const safeNext = requested.startsWith('/') && !requested.startsWith('//') ? requested : '/'

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      const recovery = (data as { redirectType?: string } | null)?.redirectType === 'recovery'
      return NextResponse.redirect(`${origin}${recovery ? '/redefinir' : safeNext}`)
    }
  }

  return NextResponse.redirect(`${origin}/auth/error`)
}
