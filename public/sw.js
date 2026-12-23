const VERSION = 'worldchat-v6'
const STATIC_CACHE = `${VERSION}-static`
const PAGE_CACHE = `${VERSION}-pages`
const OFFLINE_URL = '/offline.html'
const NAV_TIMEOUT_MS = 4000
// Registered as /sw.js?dev=1 during local development so push works without
// interfering with hot reload through the page cache.
const DEV_MODE = self.location.search.includes('dev=1')
const VAPID_PUBLIC_KEY =
  'BOvx-_SS5DuYDzNvtaneUyExQAS8c2t48cZBAkN7VNfph7lpKBQ64wlvobix54qvlJr9qjmJSOzDPYiXvO6zsRo'

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i)
  return output
}

const SHELL = [
  OFFLINE_URL,
  '/manifest.json',
  '/logo.webp',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-192.png',
  '/icon-maskable-512.png',
  '/apple-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE)
      // A single missing asset must not abort the whole install.
      await Promise.allSettled(SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' }))))
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      const keep = new Set([STATIC_CACHE, PAGE_CACHE])
      await Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})

/** Tapping a system notification brings the app forward and opens the related screen. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  let target = '/'
  try {
    const url = new URL(event.notification.data && event.notification.data.url ? event.notification.data.url : '/', self.location.origin)
    if (url.origin === self.location.origin) target = url.pathname + url.search + url.hash
  } catch {
    target = '/'
  }
  const absolute = new URL(target, self.location.origin).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        let sameOrigin = false
        try {
          sameOrigin = new URL(client.url).origin === self.location.origin
        } catch {
          sameOrigin = false
        }
        if (!sameOrigin) continue
        if ('focus' in client) await client.focus().catch(() => {})
        client.postMessage({ type: 'WC_NAVIGATE', url: absolute })
        return
      }
      if (self.clients.openWindow) await self.clients.openWindow(absolute)
    })(),
  )
})

/** Shows notifications delivered by Web Push (messages, publications, interactions). */
self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data ? event.data.text() : '' }
  }
  const title = payload.title || 'WorldChat'
  const url = typeof payload.url === 'string' ? payload.url : '/'
  event.waitUntil(
    (async () => {
      // Only stay quiet when a WorldChat tab is actually focused on screen: the in-app
      // watcher raises the toast there. If the tab is hidden, minimised or not focused,
      // the device notification is the only way the person will see the alert.
      try {
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        if (
          windows.some(
            (client) =>
              client.visibilityState === 'visible' && (typeof client.focused !== 'boolean' || client.focused),
          )
        ) {
          return
        }
      } catch {
        /* if client inspection fails, still show the notification */
      }
      await self.registration.showNotification(title, {
        body: payload.body || 'Tem novidades para si.',
        tag: payload.tag || 'worldchat-push',
        renotify: true,
        // The sender's photo (message, follow, like, comment...) goes where the app icon would be.
        icon: payload.icon || '/icon-192.png',
        badge: '/icon-192.png',
        lang: 'pt-MZ',
        dir: 'ltr',
        ...(payload.image ? { image: payload.image } : {}),
        timestamp: Date.now(),
        data: {
          url,
          kind: payload.kind || 'notification',
          ...(payload.chatId ? { chatId: payload.chatId } : {}),
        },
      })
    })(),
  )
})

/** Browsers can rotate push subscriptions; renew it so alerts keep arriving. */
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const subscription = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        })
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        for (const client of windows) client.postMessage({ type: 'WC_PUSH_RESUBSCRIBED' })
        return subscription
      } catch {
        return undefined
      }
    })(),
  )
})

const isStaticAsset = (url) =>
  url.pathname.startsWith('/_next/static/') ||
  /\.(?:png|webp|jpg|jpeg|gif|svg|ico|woff2?|css|js)$/.test(url.pathname)

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

async function putInCache(cacheName, request, response) {
  if (!response || !response.ok || response.type !== 'basic' || response.redirected) return
  try {
    const cache = await caches.open(cacheName)
    await cache.put(request, response.clone())
  } catch {
    /* quota or opaque responses are not worth failing a request over */
  }
}

async function offlineResponse() {
  const cached = await caches.match(OFFLINE_URL)
  if (cached) return cached
  return new Response(
    '<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sem ligação · WorldChat</title><body style="margin:0;display:grid;min-height:100dvh;place-items:center;background:#0a0a0a;color:#fafafa;font-family:system-ui,sans-serif;text-align:center;padding:24px\"><div><h1 style=\"margin:0 0 8px;font-size:24px\">Sem ligação à internet</h1><p style=\"margin:0 0 20px;opacity:.72;line-height:1.5\">Verifique a rede e tente novamente.</p><button onclick=\"location.reload()\" style=\"border:0;border-radius:999px;padding:12px 22px;font-weight:700;background:#fafafa;color:#0a0a0a\">Tentar novamente</button></div></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )
}

self.addEventListener('fetch', (event) => {
  if (DEV_MODE) return
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Connection probes must reach the network, otherwise a cached manifest would fake a healthy connection.
  if (url.searchParams.has('ping')) return
  // Next.js RSC payloads, API calls and media ranges always go straight to the network.
  if (url.pathname.startsWith('/api/') || url.searchParams.has('_rsc') || request.headers.has('range')) return

  if (isStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE)
        const cached = await cache.match(request)
        const network = fetch(request)
          .then((response) => {
            if (response.ok) cache.put(request, response.clone()).catch(() => {})
            return response
          })
          .catch(() => cached)

        if (cached) {
          event.waitUntil(network.then(() => undefined).catch(() => undefined))
          return cached
        }
        return network
      })(),
    )
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await withTimeout(fetch(request), NAV_TIMEOUT_MS)
          if (response.ok && !response.redirected && url.pathname !== '/offline') {
            putInCache(PAGE_CACHE, request, response.clone())
          }
          return response
        } catch {
          const pageCache = await caches.open(PAGE_CACHE)
          const cached = (await pageCache.match(request)) || (await pageCache.match(request, { ignoreSearch: true }))
          return cached || (await offlineResponse())
        }
      })(),
    )
    return
  }

  // Remaining same-origin GETs (JSON, documents): network first with a cached fallback.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) putInCache(PAGE_CACHE, request, response.clone())
        return response
      })
      .catch(async () => (await caches.match(request)) || Response.error()),
  )
})
