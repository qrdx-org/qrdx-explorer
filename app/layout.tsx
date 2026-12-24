import { Geist, Geist_Mono, Instrument_Serif } from 'next/font/google'
import './globals.css'
import { ThemeProvider } from '@/components/theme-provider'
import Navigation from '@/components/Navigation'
import Footer from '@/components/Footer'
import { StatusBar } from '@/components/chrome/StatusBar'
import { Keys } from '@/components/chrome/Keys'
import { PeekLayer } from '@/components/explorer/Peek'
import { StaleBuildGuard } from '@/components/StaleBuildGuard'
import { ChainProvider } from '@/components/explorer/ChainProvider'
import { WalletProvider } from '@/lib/wallet/WalletContext'
import type { Metadata, Viewport } from 'next'

const sans = Geist({ subsets: ['latin'], variable: '--font-geist' })
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' })
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: 'italic', variable: '--font-instrument' })

export const metadata: Metadata = {
  title: 'QRDX Explorer: the whole chain, live',
  description: 'See every block, transaction, account, token and market on QRDX as it happens, told in plain words.',
  keywords: ['quantum resistant', 'blockchain explorer', 'QRDX', 'transactions', 'blocks', 'addresses', 'validators', 'post-quantum cryptography'],
  authors: [{ name: 'QRDX Foundation' }],
  creator: 'QRDX Foundation',
  publisher: 'QRDX Foundation',
  icons: {
    icon: '/logo.png',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://explorer.qrdx.org',
    title: 'QRDX Explorer: the whole chain, live',
    description: 'See every block, transaction, account, token and market on QRDX as it happens, told in plain words.',
    siteName: 'QRDX Explorer',
    images: [
      {
        url: 'https://explorer.qrdx.org/logo.png',
        width: 1200,
        height: 630,
        alt: 'QRDX Explorer',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'QRDX Explorer: the whole chain, live',
    description: 'See every block, transaction, account, token and market on QRDX as it happens, told in plain words.',
    images: ['https://explorer.qrdx.org/logo.png'],
    creator: '@qrdx_org',
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
  ],
}

/**
 * Runs before any of the page's code: when a build file (/_next/static) fails to load, the
 * page was served from a copy older than the last deploy, and without that file it can show
 * neither styles nor scripts. Reload once (at most once a minute) to get the current page.
 * Inline, because the files that would otherwise handle it are the ones missing.
 */
const ASSET_RECOVERY = `(function(){var K='qrdx-explorer:asset-reload';window.addEventListener('error',function(e){var t=e&&e.target;if(!t||t===window)return;var u=(t.src||t.href||'')+'';if(u.indexOf('/_next/static/')<0)return;try{var last=Number(sessionStorage.getItem(K)||0);if(Date.now()-last<60000)return;sessionStorage.setItem(K,String(Date.now()))}catch(_){return}location.reload()},true)})()`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ASSET_RECOVERY }} />
      </head>
      <body className={`${sans.className} ${sans.variable} ${mono.variable} ${serif.variable}`}>
        <StaleBuildGuard />
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <ChainProvider>
            <WalletProvider>
              <div className="flex min-h-screen flex-col bg-background">
                <Navigation />
                <main id="main" className="min-w-0 flex-1">{children}</main>
                <Footer />
                <StatusBar />
              </div>
              <Keys />
              <PeekLayer />
            </WalletProvider>
          </ChainProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
