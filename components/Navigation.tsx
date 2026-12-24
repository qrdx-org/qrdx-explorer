'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, ChevronDown, Search } from 'lucide-react'
import { useChain, useHead } from '@/components/explorer/ChainProvider'
import { Collapse, Eyebrow, RollingNumber } from '@/components/motion'
import { LINKS, PAGES, pageOf } from '@/lib/nav'
import { cn } from '@/lib/utils'
import { Wordmark } from './chrome/Logo'
import { SearchDialog, openSearch } from './chrome/SearchDialog'
import NetworkSwitcher from './NetworkSwitcher'
import { ThemeToggle } from './theme-toggle'
import { ConnectButton } from './wallet/ConnectButton'

const MAIN = PAGES.filter((p) => p.group === 'main')
const NETWORK = PAGES.filter((p) => p.group === 'network')
const LINK = 'relative z-[1] flex h-9 items-center gap-1 rounded-md px-2.5 text-sm transition-colors duration-200 focus-visible:-outline-offset-2 xl:px-3.5'

/** The site's header: frosted, every page by name, the chain's height as it moves. */
export default function Navigation() {
  const path = usePathname() ?? ''
  const here = pageOf(path)
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [path])
  return (
    <>
      <header className="frost sticky top-0 z-40 border-b border-foreground/10">
        <div className="mx-auto flex h-14 w-full items-center gap-1 px-3 sm:px-5">
          <Link href="/" className="press -ml-1 mr-1 flex items-center rounded-md p-1 sm:mr-3" aria-label="QRDX Explorer">
            <Wordmark />
          </Link>
          <NavTabs here={here?.href} />
          <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
            <Height />
            <button
              type="button"
              onClick={openSearch}
              className="press hidden h-8 w-36 items-center gap-2 rounded-full border border-foreground/10 bg-foreground/[0.03] px-3 text-[13px] text-muted-foreground hover:border-foreground/25 hover:text-foreground md:flex xl:w-52"
            >
              <Search className="h-3.5 w-3.5" /> Search
              <kbd className="ml-auto font-mono text-[10px] tracking-wide opacity-70">⌘K</kbd>
            </button>
            <button type="button" onClick={openSearch} aria-label="Search" className="press flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.07] hover:text-foreground md:hidden">
              <Search className="h-[18px] w-[18px]" />
            </button>
            <NetworkSwitcher />
            <ThemeToggle className="hidden sm:inline-flex" />
            <ConnectButton />
            <button type="button" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open} className="press relative flex h-9 w-9 items-center justify-center rounded-md hover:bg-foreground/[0.07] lg:hidden">
              <span className={cn('absolute h-[1.5px] w-[18px] bg-foreground transition-transform duration-500 ease-out-expo', open ? 'rotate-45' : '-translate-y-[3.5px]')} />
              <span className={cn('absolute h-[1.5px] w-[18px] bg-foreground transition-transform duration-500 ease-out-expo', open ? '-rotate-45' : 'translate-y-[3.5px]')} />
            </button>
          </div>
        </div>
        <span aria-hidden className="scroll-progress absolute inset-x-0 -bottom-px h-px bg-foreground/60" />
        <div className="absolute inset-x-0 top-full bg-background lg:hidden">
          <Collapse open={open} className="max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-b px-5 pb-6">
            <MenuList title="Explore" items={MAIN} here={here?.href} />
            <MenuList title="Network" items={NETWORK} here={here?.href} />
            <div className="flex items-center justify-between pt-5 text-[15px]">
              Light or dark
              <ThemeToggle />
            </div>
          </Collapse>
        </div>
      </header>
      <SearchDialog />
    </>
  )
}

function MenuList({ title, items, here }: { title: string; items: typeof PAGES; here?: string }) {
  return (
    <div className="pt-5">
      <Eyebrow>{title}</Eyebrow>
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i.href === here ? 'page' : undefined} className="flex items-baseline justify-between gap-4 border-b py-3 text-[15px]">
          <span className={cn('shrink-0', i.href === here && 'font-medium')}>{i.label}</span>
          <span className="truncate text-xs text-muted-foreground">{i.text}</span>
        </Link>
      ))}
    </div>
  )
}

/** The pages. A soft plate slides under the pointer; an ink line on the bar's edge marks where you are. */
function NavTabs({ here }: { here?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState<{ x: number; w: number } | null>(null)
  const [line, setLine] = useState<{ x: number; w: number } | null>(null)
  useLayoutEffect(() => {
    const place = () => {
      const el = box.current?.querySelector<HTMLElement>('[data-here]')
      setLine(el?.offsetWidth ? { x: el.offsetLeft, w: el.offsetWidth } : null)
    }
    place()
    const ro = new ResizeObserver(place)
    if (box.current) ro.observe(box.current)
    return () => ro.disconnect()
  }, [here])
  const inNetwork = NETWORK.find((p) => p.href === here)
  return (
    <nav
      ref={box}
      aria-label="Pages"
      onPointerOver={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')
        if (el) setOver({ x: el.offsetLeft, w: el.offsetWidth })
      }}
      onPointerLeave={() => setOver(null)}
      className="relative hidden h-full items-center lg:flex"
    >
      <span
        aria-hidden
        className={cn('absolute left-0 h-8 rounded-md bg-foreground/[0.06] transition-[transform,width,opacity] duration-500 ease-out-expo', over ? 'opacity-100' : 'opacity-0')}
        style={over ? { width: over.w, transform: `translateX(${over.x}px)` } : undefined}
      />
      {MAIN.map((p) => (
        <Link key={p.href} href={p.href} data-tab="" data-here={p.href === here ? '' : undefined} aria-current={p.href === here ? 'page' : undefined} className={cn(LINK, p.href === here ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}>
          {p.label}
        </Link>
      ))}
      <HoverMenu
        trigger={(open) => (
          <>
            {inNetwork?.label ?? 'Network'}
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-500 ease-out-expo', open && 'rotate-180')} />
          </>
        )}
        here={!!inNetwork}
      >
        {NETWORK.map((p) => (
          <Link key={p.href} href={p.href} aria-current={p.href === here ? 'page' : undefined} className={cn('block rounded-lg px-3 py-2.5 transition-colors hover:bg-foreground/[0.06] focus-visible:-outline-offset-2', p.href === here && 'bg-foreground/[0.06]')}>
            <span className="block text-sm font-medium">{p.label}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{p.text}</span>
          </Link>
        ))}
        <a href={LINKS.guide} target="_blank" rel="noopener noreferrer" className="mt-1 flex items-center justify-between rounded-lg border-t px-3 pb-2 pt-3 text-xs text-muted-foreground transition-colors hover:text-foreground">
          How to read the explorer <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </HoverMenu>
      <span
        aria-hidden
        className={cn('absolute -bottom-px left-0 h-[1.5px] bg-foreground transition-[transform,width,opacity] duration-700 ease-out-expo', line ? 'opacity-100' : 'opacity-0')}
        style={line ? { width: Math.max(0, line.w - 24), transform: `translateX(${line.x + 12}px)` } : undefined}
      />
    </nav>
  )
}

function HoverMenu({ trigger, here, children }: { trigger: (open: boolean) => ReactNode; here: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const path = usePathname()
  const box = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => setOpen(false), [path])
  // The mouse opens it at once and may cut a corner on its way to the panel.
  const hover = (to: boolean) => (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    clearTimeout(timer.current)
    if (to) setOpen(true)
    else timer.current = setTimeout(() => setOpen(false), 140)
  }
  return (
    <div
      ref={box}
      data-tab=""
      data-here={here ? '' : undefined}
      onPointerEnter={hover(true)}
      onPointerLeave={hover(false)}
      onBlur={(e) => !box.current?.contains(e.relatedTarget) && setOpen(false)}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      className="relative"
    >
      <button
        type="button"
        aria-expanded={open}
        onPointerDown={(e) => e.pointerType !== 'mouse' && setOpen((o) => !o)}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpen((o) => !o))}
        className={cn(LINK, here ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
      >
        {trigger(open)}
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 pt-2.5">
          <div className="menu pop pop-up w-72 p-1.5">{children}</div>
        </div>
      )}
    </div>
  )
}

/** The chain's height, a block at a time. */
function Height() {
  const { stream } = useChain()
  const head = useHead()
  if (head < 0) return null
  return (
    <Link href="/blocks" title="Newest block" className="hidden items-center gap-2 rounded-md px-2 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:text-foreground min-[1440px]:inline-flex">
      <span className={cn('h-1.5 w-1.5 rounded-full', stream.state === 'live' ? 'pulse-dot bg-bid text-bid' : stream.state === 'offline' ? 'bg-ask' : 'bg-warn')} />
      <RollingNumber instant value={`#${head.toLocaleString('en-US')}`} />
    </Link>
  )
}
