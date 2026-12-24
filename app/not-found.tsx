'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, Search } from 'lucide-react'
import { openSearch } from '@/components/chrome/SearchDialog'
import { PageHeader, WRAP } from '@/components/motion'
import { PAGES } from '@/lib/nav'
import { cn } from '@/lib/utils'

/** What an address on this site might have meant: a bare hash, account or height, or a page's other name. */
function meant(path: string): { href: string; text: string } | null {
  const last = decodeURIComponent(path.split('/').filter(Boolean).pop() ?? '')
  if (/^\d{1,12}$/.test(last)) return { href: `/block/${last}`, text: `Block ${Number(last).toLocaleString('en-US')}` }
  if (/^0x[\da-f]{40}$/i.test(last) || /^0x(PQ|POOL|VETO|BRDG)[\da-z]+$/i.test(last)) return { href: `/address/${last}`, text: 'That account' }
  if (/^(0x)?[\da-f]{64}$/i.test(last)) return { href: `/tx/${last}`, text: 'That transaction' }
  const first = path.split('/').filter(Boolean)[0]?.toLowerCase() ?? ''
  const page = first.length > 2 ? PAGES.find((p) => p.href.slice(1).startsWith(first) || first.startsWith(p.href.slice(1)) || p.words?.split(' ').includes(first)) : undefined
  return page ? { href: page.href, text: page.label } : null
}

export default function NotFound() {
  const path = usePathname()
  // One prerendered page serves every missing address, so the guess waits for the browser's own path.
  const [guess, setGuess] = useState<ReturnType<typeof meant>>(null)
  useEffect(() => setGuess(meant(path ?? '/')), [path])
  return (
    <div>
      <PageHeader eyebrow="Not found" title={[{ text: 'Nothing is' }, { text: 'here', serif: true }]} text="This address leads nowhere on the explorer. Search for what you were after, or pick a page.">
        <div className="flex flex-wrap items-center gap-3">
          {guess && (
            <Link href={guess.href} className="press group inline-flex h-12 items-center gap-2 rounded-2xl bg-primary px-5 text-sm font-medium text-primary-foreground">
              {guess.text} <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
            </Link>
          )}
          <button type="button" onClick={openSearch} className="field press flex h-12 w-full max-w-md items-center gap-3 rounded-2xl px-4 text-left text-sm text-muted-foreground hover:border-foreground/40">
            <Search className="h-4 w-4" /> Address, hash, block or token
          </button>
        </div>
      </PageHeader>
      <div className={cn(WRAP, 'grid gap-x-10 py-8 pb-20 sm:grid-cols-2')}>
        {PAGES.map((p) => (
          <Link key={p.href} href={p.href} className="group flex items-center justify-between gap-4 border-b border-foreground/[0.09] py-4 transition-colors hover:border-foreground/40">
            <span>
              <span className="block text-[15px] font-medium tracking-tight">{p.label}</span>
              <span className="mt-0.5 block text-[13px] text-muted-foreground">{p.text}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 group-hover:translate-x-1 group-hover:text-foreground" />
          </Link>
        ))}
      </div>
    </div>
  )
}
