/** Public origin for links sent by email. Never falls back to localhost on a deployed site. */
export function siteOriginFromRequest(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (configured) return configured.replace(/\/+$/, '')

  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  if (production) return `https://${production.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`

  const forwardedHost = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '')
    .split(',')[0]
    .trim()
  if (forwardedHost) {
    const forwardedProto = (request.headers.get('x-forwarded-proto') ?? '').split(',')[0].trim()
    const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(forwardedHost)
    const proto = forwardedProto || (isLocal ? 'http' : 'https')
    return `${proto}://${forwardedHost}`
  }

  return new URL(request.url).origin
}
