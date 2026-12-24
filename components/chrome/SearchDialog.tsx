'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Blocks, CornerDownLeft, Hash, Image as ImageIcon, Search, Star, Wallet } from 'lucide-react'
import { useHead } from '@/components/explorer/ChainProvider'
import { useTokenMap, useUsdPrices, usdOf } from '@/components/explorer/data'
import { fmtUsd } from '@/components/explorer/ui'
import { Shimmer } from '@/components/motion'
import { TokenAvatar, VerifiedMark } from '@/components/profile/ProfileBits'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { formatAddress, formatHash } from '@/lib/format'
import { clearRecent, keptHref, nameIn, useKept, type KeptItem } from '@/lib/kept'
import { searchKnownAddresses } from '@/lib/known-addresses'
import { PAGES } from '@/lib/nav'
import { opLabel } from '@/lib/ops'
import { detectAddressFormat, getBlock } from '@/lib/qrdx'
import { sameAccount } from '@/lib/qrdx/account-id'
import { getIndexedTransaction } from '@/lib/qrdx/indexed'
import { getNftCollections, type NftCollection } from '@/lib/qrdx/nfts'
import { QNS_NAME, resolveName } from '@/lib/qrdx/qns'
import { tellText } from '@/lib/story'
import { verifiedToken } from '@/lib/verified-tokens'
import { cn } from '@/lib/utils'

export const OPEN_SEARCH = 'qrdx-explorer:search'
export const openSearch = () => window.dispatchEvent(new Event(OPEN_SEARCH))

interface Item {
  key: string
  group: string
  icon: ReactNode
  title: ReactNode
  sub?: ReactNode
  right?: ReactNode
  href: string
}

let collectionList: Promise<NftCollection[]> | null = null
const collections = () => (collectionList ??= getNftCollections().catch(() => ((collectionList = null), [] as NftCollection[])))

const Glyph = ({ children }: { children: ReactNode }) => <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground/[0.07] text-muted-foreground [&_svg]:h-3.5 [&_svg]:w-3.5">{children}</span>

/** What a number, hash, address or name.qrdx leads to: undefined while it is being looked up, null when it is none of those. */
function useDirect(q: string, head: number): Item[] | null | undefined {
  const tokens = useTokenMap()
  const [found, setFound] = useState<{ q: string; items: Item[] } | null>(null)
  const number = /^#?[\d,]+$/.test(q) ? Number(q.replace(/[#,]/g, '')) : null
  const address = detectAddressFormat(q) ? q : null
  const hash = /^(0x)?[0-9a-f]{64}$/i.test(q) ? q : null
  const name = QNS_NAME.test(q.toLowerCase()) ? q.toLowerCase() : /^[a-z0-9][a-z0-9-]{1,57}[a-z0-9]$/i.test(q) && number === null ? `${q.toLowerCase()}.qrdx` : null
  const typedName = name !== null && q.includes('.')

  useEffect(() => {
    if (!hash && !name) return
    let live = true
    const done = (items: Item[]) => live && setFound({ q, items })
    const timer = setTimeout(async () => {
      if (hash) {
        const [block, tx] = await Promise.all([getBlock(hash).catch(() => null), getIndexedTransaction(hash)])
        if (block) done([{ key: 'hash-block', group: 'Found', icon: <Glyph><Blocks /></Glyph>, title: `Block #${block.height.toLocaleString('en-US')}`, sub: formatHash(block.hash, 16, 12), href: `/block/${block.height}` }])
        else
          done([
            {
              key: 'hash-tx',
              group: tx ? 'Found' : 'Look for it',
              icon: <Glyph><Hash /></Glyph>,
              title: tx ? opLabel(tx) : 'Transaction',
              sub: tx ? tellText(tx, tokens, (a) => formatAddress(a, 6, 4)) : `${formatHash(hash, 16, 12)}: not on the chain yet`,
              href: `/tx/${hash}`,
            },
          ])
      } else {
        const to = await resolveName(name!).catch(() => null)
        done(to ? [{ key: 'name', group: 'Name', icon: <Glyph><Wallet /></Glyph>, title: name!, sub: `points to ${formatAddress(to, 12, 8)}`, href: `/address/${to}` }] : [])
      }
    }, 180)
    return () => {
      live = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  if (number !== null && Number.isSafeInteger(number)) {
    const ahead = head >= 0 && number > head
    return [
      {
        key: 'block',
        group: 'Block',
        icon: <Glyph><Blocks /></Glyph>,
        title: `Block #${number.toLocaleString('en-US')}`,
        sub: ahead ? `not made yet: ${(number - head).toLocaleString('en-US')} blocks from now` : head >= 0 ? (number === head ? 'the newest' : `${(head - number).toLocaleString('en-US')} blocks ago`) : undefined,
        href: `/block/${number}`,
      },
    ]
  }
  if (address) return [{ key: 'address', group: 'Account', icon: <Glyph><Wallet /></Glyph>, title: tokens.get(address.toLowerCase())?.name ?? 'Account', sub: formatAddress(address, 14, 10), href: `/address/${address}` }]
  if (hash) return found?.q === q ? found.items : undefined
  if (name) return found?.q === q ? found.items : typedName ? undefined : null
  return null
}

/** Search anything: ⌘K, Ctrl+K or "/". Empty, it offers what you starred, what you opened lately and every page. */
export function SearchDialog() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const show = () => setOpen(true)
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
      if ((e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener(OPEN_SEARCH, show)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener(OPEN_SEARCH, show)
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent hideClose aria-describedby={undefined} className="top-[10vh] flex max-h-[min(36rem,80dvh)] max-w-xl translate-y-0 flex-col gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Search the chain</DialogTitle>
        {open && <Finder close={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function Finder({ close }: { close: () => void }) {
  const router = useRouter()
  const head = useHead(1000)
  const kept = useKept()
  const tokens = useTokenMap()
  const [q, setQ] = useState('')
  const [cursor, setCursor] = useState(0)
  const [nfts, setNfts] = useState<NftCollection[]>([])
  const list = useRef<HTMLDivElement>(null)
  const text = q.trim()
  const needle = text.toLowerCase()
  const direct = useDirect(text, head)
  useEffect(() => {
    void collections().then(setNfts)
  }, [])

  const tokenHits = useMemo(
    () =>
      needle
        ? [...tokens.values()]
            .filter((t) => t.symbol.toLowerCase().includes(needle) || t.name.toLowerCase().includes(needle))
            // A verified token leads: a copy with the same symbol never sits above the real one.
            .sort((a, b) => Number(!!verifiedToken(b.token_address)) - Number(!!verifiedToken(a.token_address)) || Number(b.symbol.toLowerCase() === needle) - Number(a.symbol.toLowerCase() === needle))
            .slice(0, 6)
        : [],
    [tokens, needle]
  )
  const prices = useUsdPrices(tokenHits.map((t) => t.token_address))

  const items = useMemo<Item[]>(() => {
    const of = (i: KeptItem, group: string): Item => {
      const name = nameIn(kept, i.id)
      const token = tokens.get(i.id.toLowerCase())
      const block = i.kind === 'block'
      return {
        key: `${group}:${i.kind}:${i.id}`,
        group,
        icon: token ? <TokenAvatar address={i.id} symbol={token.symbol} size={28} /> : <Glyph>{group === 'Starred' ? <Star /> : block ? <Blocks /> : i.kind === 'tx' ? <Hash /> : <Wallet />}</Glyph>,
        title: name ?? token?.name ?? i.label ?? (block ? `Block #${Number(i.id).toLocaleString('en-US')}` : i.kind === 'tx' ? 'Transaction' : 'Account'),
        sub: block ? undefined : i.kind === 'tx' ? formatHash(i.id, 12, 8) : formatAddress(i.id, 12, 8),
        href: keptHref(i),
      }
    }
    const page = (p: (typeof PAGES)[number]): Item => ({
      key: p.href,
      group: 'Go to',
      icon: <Glyph><ArrowRight /></Glyph>,
      title: p.label,
      sub: p.text,
      right: <kbd className="hidden font-mono text-[10px] text-muted-foreground sm:inline">G {p.key.toUpperCase()}</kbd>,
      href: p.href,
    })
    if (!needle) return [...kept.stars.slice(0, 6).map((i) => of(i, 'Starred')), ...kept.recent.filter((r) => !kept.stars.some((s) => s.kind === r.kind && s.id === r.id)).slice(0, 5).map((i) => of(i, 'Opened lately')), ...PAGES.map(page)]
    const mine = [...new Map([...kept.stars, ...kept.recent].map((i) => [`${i.kind}:${i.id}`, i])).values()].filter((i) => `${i.label ?? ''} ${nameIn(kept, i.id) ?? ''}`.toLowerCase().includes(needle))
    const named = kept.names.filter((x) => x.name.toLowerCase().includes(needle) && !mine.some((m) => sameAccount(m.id, x.address)))
    return [
      ...(direct ?? []),
      ...tokenHits.map((t): Item => {
        const usd = usdOf(prices, t.token_address)
        return {
          key: t.token_address,
          group: 'Tokens',
          icon: <TokenAvatar address={t.token_address} symbol={t.symbol} size={28} />,
          title: (
            <>
              {t.symbol} <VerifiedMark address={t.token_address} />
            </>
          ),
          sub: t.name,
          right: usd ? <span className="num text-xs">{fmtUsd(Number(usd.price))}</span> : <span className="font-mono text-[11px] text-muted-foreground">{formatAddress(t.token_address, 6, 4)}</span>,
          href: `/address/${t.token_address}`,
        }
      }),
      ...mine.slice(0, 4).map((i) => of(i, 'Yours')),
      ...named.slice(0, 4).map((x): Item => ({ key: `n:${x.address}`, group: 'Yours', icon: <Glyph><Wallet /></Glyph>, title: x.name, sub: formatAddress(x.address, 12, 8), href: `/address/${x.address}` })),
      ...nfts
        .filter((c) => c.name.toLowerCase().includes(needle) || c.symbol.toLowerCase().includes(needle))
        .slice(0, 4)
        .map((c): Item => ({ key: c.collection, group: 'NFTs', icon: <Glyph><ImageIcon /></Glyph>, title: c.name, sub: `${c.supply.toLocaleString('en-US')} items`, href: `/address/${c.collection}` })),
      ...Object.entries(searchKnownAddresses(text))
        .slice(0, 4)
        .map(([a, k]): Item => ({ key: `k:${a}`, group: 'Known accounts', icon: <Glyph><Wallet /></Glyph>, title: k.name, sub: k.description, href: `/address/${a}` })),
      ...PAGES.filter((p) => `${p.label} ${p.text} ${p.words ?? ''}`.toLowerCase().includes(needle)).slice(0, 4).map(page),
    ]
  }, [needle, text, kept, tokens, direct, tokenHits, prices, nfts])

  useEffect(() => setCursor(0), [needle])
  const at = Math.min(cursor, Math.max(0, items.length - 1))
  useEffect(() => {
    list.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [at])

  const go = (i: Item | undefined, e?: { metaKey: boolean; ctrlKey: boolean }) => {
    if (!i) return
    if (e && (e.metaKey || e.ctrlKey)) return void window.open(i.href, '_blank')
    close()
    router.push(i.href)
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b px-4">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setCursor(items.length ? (at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length : 0)
            }
            if (e.key === 'Enter') {
              e.preventDefault()
              go(items[at], e)
            }
          }}
          role="combobox"
          aria-expanded
          aria-controls="search-results"
          aria-activedescendant={items[at] ? `search-${at}` : undefined}
          spellCheck={false}
          autoComplete="off"
          placeholder="Block, transaction, account, name.qrdx or token"
          className="h-14 w-full bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
        />
        <kbd className="hidden rounded-md border border-foreground/15 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:block">esc</kbd>
      </div>
      <div ref={list} id="search-results" role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {direct === undefined && (
          <div className="flex items-center gap-3 px-2.5 py-2">
            <Shimmer className="h-7 w-7 rounded-full" />
            <Shimmer className="h-3.5 w-48" />
          </div>
        )}
        {items.map((it, i) => (
          <div key={it.key}>
            {it.group !== items[i - 1]?.group && (
              <div className="flex items-center justify-between px-2.5 pb-1 pt-3 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground first:pt-1.5">
                {it.group}
                {it.group === 'Opened lately' && (
                  <button type="button" onClick={clearRecent} className="font-sans text-[11px] normal-case tracking-normal hover:text-foreground">
                    Clear
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              id={`search-${i}`}
              data-i={i}
              role="option"
              aria-selected={i === at}
              tabIndex={-1}
              onPointerMove={() => i !== at && setCursor(i)}
              onClick={(e) => go(it, e)}
              className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left', i === at && 'bg-foreground/[0.07]')}
            >
              {it.icon}
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 truncate text-sm font-medium leading-tight">{it.title}</span>
                {it.sub && <span className="block truncate text-xs leading-snug text-muted-foreground">{it.sub}</span>}
              </span>
              {it.right}
              {i === at && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
            </button>
          </div>
        ))}
        {needle && !items.length && direct !== undefined && (
          <p className="px-6 py-10 text-center text-[13px] leading-relaxed text-muted-foreground">
            {/\.qrdx$/i.test(text) ? `${needle} is not registered, or points nowhere.` : 'Nothing by that name. Try a block number, a 64-character hash, an address (0x… or 0xPQ…), a name.qrdx or a token.'}
          </p>
        )}
      </div>
    </>
  )
}
