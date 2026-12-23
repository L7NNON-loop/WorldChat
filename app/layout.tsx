import type { Metadata, Viewport } from 'next'
import { Bricolage_Grotesque, Geist } from 'next/font/google'
import { ConnectionStatus } from '@/components/eco/connection-status'
import { InstallDialog } from '@/components/eco/install-dialog'
import { PwaRegister } from '@/components/eco/pwa-register'
import { RecoveryRedirect } from '@/components/eco/recovery-redirect'
import { AppToaster } from '@/components/eco/toast-host'
import { AuthProvider } from '@/lib/auth-context'
import { ConnectionProvider } from '@/lib/connection'
import { ThemeProvider, themeInitScript } from '@/lib/theme'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-bricolage' })

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'WorldChat — Partilhe, converse e ganhe',
    template: '%s · WorldChat',
  },
  description:
    'WorldChat é a rede social para partilhar publicações, reels e histórias, conversar em privado e em grupo, e ganhar dinheiro com o seu conteúdo.',
  applicationName: 'WorldChat',
  authors: [{ name: 'Milionário Mods' }],
  creator: 'Milionário Mods',
  publisher: 'Milionário Mods',
  keywords: ['WorldChat', 'rede social', 'Moçambique', 'publicações', 'reels', 'histórias', 'mensagens', 'criadores de conteúdo'],
  manifest: '/manifest.json',
  appleWebApp: { capable: true, title: 'WorldChat', statusBarStyle: 'default' },
  formatDetection: { telephone: false, address: false, email: false },
  icons: {
    icon: [
      { url: '/logo.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon-light-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: '/icon-192.png',
  },
  openGraph: {
    title: 'WorldChat — Partilhe, converse e ganhe',
    description:
      'Partilhe momentos, converse em privado e em grupo e ganhe com o seu conteúdo. Torne-se criador e convide amigos.',
    siteName: 'WorldChat',
    type: 'website',
    locale: 'pt_MZ',
    images: [{ url: '/icon-512.png', width: 512, height: 512, alt: 'Emblema da WorldChat' }],
  },
  twitter: {
    card: 'summary',
    title: 'WorldChat — Partilhe, converse e ganhe',
    description: 'Partilhe momentos, converse em privado e em grupo e ganhe com o seu conteúdo.',
    images: ['/icon-512.png'],
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light dark',
  interactiveWidget: 'resizes-content',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt" suppressHydrationWarning className={`bg-background ${geist.variable} ${bricolage.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased">
        <ThemeProvider>
          <ConnectionProvider>
            <AuthProvider>{children}</AuthProvider>
            <RecoveryRedirect />
            <ConnectionStatus />
            <InstallDialog />
          </ConnectionProvider>
        </ThemeProvider>
        <AppToaster />
        <PwaRegister />
      </body>
    </html>
  )
}
