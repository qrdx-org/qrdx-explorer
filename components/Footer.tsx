import Link from 'next/link'
import { WRAP } from '@/components/motion/wrap'
import { LINKS, PAGES } from '@/lib/nav'
import { cn } from '@/lib/utils'
import { Wordmark } from './chrome/Logo'

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  { title: 'Explore', links: PAGES.filter((p) => p.group === 'main') },
  { title: 'Network', links: PAGES.filter((p) => p.group === 'network') },
  {
    title: 'Developers',
    links: [
      { label: 'Documentation', href: LINKS.docs },
      { label: 'Explorer guide', href: LINKS.guide },
      { label: 'Node API', href: LINKS.nodeApi },
      { label: 'Trade API', href: LINKS.tradeApi },
      { label: 'QRDX Script', href: LINKS.script },
      { label: 'Source', href: LINKS.source },
    ],
  },
  {
    title: 'QRDX',
    links: [
      { label: 'qrdx.org', href: LINKS.website },
      { label: 'Trade', href: LINKS.trade },
      { label: 'Wallet', href: LINKS.wallet },
      { label: 'Whitepaper', href: LINKS.whitepaper },
    ],
  },
]
const SOCIAL = [
  { href: 'https://x.com/qrdx_org', label: 'X' },
  { href: 'https://t.me/qrdx_official', label: 'Telegram' },
  { href: 'https://github.com/qrdx-org', label: 'GitHub' },
]
const LINK = 'text-sm text-muted-foreground transition-colors hover:text-foreground'

export default function Footer() {
  return (
    <footer className="relative mt-24 overflow-hidden border-t">
      <div className={cn(WRAP, 'grid grid-cols-2 gap-x-6 gap-y-12 py-14 md:grid-cols-[1.5fr_repeat(4,1fr)]')}>
        <div className="col-span-2 md:col-span-1">
          <Wordmark />
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-muted-foreground">The QRDX chain, read live from its nodes: every block, transaction, account and market.</p>
          <p className="mt-5 flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
            <span className="h-px w-5 bg-signal" />
            ML-DSA-65 · NIST FIPS 204
          </p>
          <div className="mt-6 flex gap-4 text-sm">
            {SOCIAL.map((s) => (
              <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" className="text-muted-foreground underline decoration-foreground/20 underline-offset-4 transition-colors hover:text-foreground hover:decoration-foreground">
                {s.label}
              </a>
            ))}
          </div>
        </div>
        {COLUMNS.map((c) => (
          <div key={c.title}>
            <h3 className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">{c.title}</h3>
            <ul className="mt-5 space-y-3">
              {c.links.map((l) => (
                <li key={l.href}>
                  {l.href.startsWith('/') ? (
                    <Link href={l.href} className={LINK}>
                      {l.label}
                    </Link>
                  ) : (
                    <a href={l.href} target="_blank" rel="noopener noreferrer" className={LINK}>
                      {l.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {/* The name, cut off by the page's edge: a sign-off, not a logo. */}
      <div aria-hidden className={cn(WRAP, 'pointer-events-none select-none text-foreground/[0.045]')}>
        <svg viewBox="0 0 1000 214" className="block w-full" fill="currentColor">
          <text x="-6" y="262" textLength="1006" lengthAdjust="spacing" fontSize="352" fontWeight="600" style={{ fontFamily: 'var(--font-geist), sans-serif' }}>
            QRDX
          </text>
        </svg>
      </div>
      <div className="relative border-t bg-background">
        <div className={cn(WRAP, 'flex flex-col gap-2 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between')}>
          <span>© {new Date().getFullYear()} QRDX Foundation</span>
          <span>Chain data comes from the node you chose. USD prices are reference data from trade.qrdx.org.</span>
        </div>
      </div>
    </footer>
  )
}
