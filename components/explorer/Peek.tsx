'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { createPortal } from 'react-dom'
import { Shimmer } from '@/components/motion'
import { ProfileAvatar, TokenAvatar, VerifiedMark } from '@/components/profile/ProfileBits'
import { Sparkline } from '@/components/charts/Bars'
import { formatAddress, formatHash, formatQrdx } from '@/lib/format'
import { usePrivateName } from '@/lib/kept'
import { getKnownAddress } from '@/lib/known-addresses'
import { opLabel } from '@/lib/ops'
import { useProfile } from '@/lib/profiles/client'
import { getAddressBalance, getBlockHeader, type ExplorerBlock } from '@/lib/qrdx'
import { protocolKind } from '@/lib/qrdx/accounts'
import { getAddressHistory, getBlockTransactions, getCandles, getIndexedTransaction, isOracleVote, type IndexedTx, type NativeToken } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'
import { useChain } from './ChainProvider'
import { TimeAgo } from './common'
import { useSpotMarket, useTokenMap, useUsdPrices, usdOf } from './data'
import { Story } from './Story'
import { Pill, fmtCompact, fmtPct, fmtUsd, toneOf } from './ui'

/**
 * A preview of whatever a link leads to: rest the pointer on any block, transaction, account or token.
 * One layer for the whole site, listening for links marked `data-peek="block:1234"`, so a table of a
 * hundred links costs nothing until one is pointed at. Mouse only: on a touch screen a tap opens the page.
 */
const OPEN_MS = 320
const NEXT_MS = 90
const CLOSE_MS = 140
const WIDTH = 320

interface Target {
  key: string
  rect: DOMRect
}

export function PeekLayer() {
  const [target, setTarget] = useState<Target | null>(null)
  const shown = useRef(false)
  const card = useRef<HTMLDivElement>(null)
  const path = usePathname()
  useEffect(() => setTarget(null), [path])
  useEffect(() => {
    shown.current = !!target
  }, [target])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let over: string | null = null
    const close = () => {
      clearTimeout(timer)
      over = null
      setTarget(null)
    }
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const el = e.target instanceof Element ? e.target : null
      if (el && card.current?.contains(el)) {
        clearTimeout(timer)
        return
      }
      const link = el?.closest<HTMLElement>('[data-peek]')
      const key = link?.dataset.peek ?? null
      if (key === over) return
      over = key
      clearTimeout(timer)
      if (link && key) timer = setTimeout(() => link.isConnected && setTarget({ key, rect: link.getBoundingClientRect() }), shown.current ? NEXT_MS : OPEN_MS)
      else if (shown.current) timer = setTimeout(close, CLOSE_MS)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('pointerover', onOver)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, { passive: true })
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close)
    }
  }, [])

  if (!target) return null
  return createPortal(<Card key={target.key} target={target} box={card} />, document.body)
}

function Card({ target, box }: { target: Target; box: React.RefObject<HTMLDivElement | null> }) {
  const [kind, ...rest] = target.key.split(':')
  const id = rest.join(':')
  const [up, setUp] = useState(false)
  const { rect } = target
  // Over the link when there is no room under it.
  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? 0
    setUp(rect.bottom + Math.max(h, 190) + 12 > window.innerHeight && rect.top > Math.max(h, 190) + 12)
  }, [rect, box])
  const left = Math.min(Math.max(8, rect.left - 12), window.innerWidth - WIDTH - 8)
  return (
    <div
      ref={box}
      role="tooltip"
      className={cn('menu pop fixed z-[70] overflow-hidden text-[13px] text-popover-foreground', !up && 'pop-up')}
      style={{ width: WIDTH, left, ...(up ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }) }}
    >
      {kind === 'block' ? <BlockPeek height={Number(id)} /> : kind === 'tx' ? <TxPeek hash={id} /> : <AddressPeek address={id} />}
    </div>
  )
}

// Asked once, kept for half a minute: moving back over a link shows it at once.
const cache = new Map<string, { at: number; value: Promise<unknown> }>()
function useOnce<T>(key: string, load: () => Promise<T>): T | null | undefined {
  const [value, setValue] = useState<T | null | undefined>(undefined)
  useEffect(() => {
    let hit = cache.get(key)
    if (!hit || Date.now() - hit.at > 30_000) {
      hit = { at: Date.now(), value: load().catch(() => null) }
      cache.set(key, hit)
      if (cache.size > 200) cache.delete(cache.keys().next().value!)
    }
    let live = true
    void hit.value.then((v) => live && setValue(v as T | null))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return value
}

const Line = ({ k, children }: { k: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4 py-1">
    <span className="shrink-0 text-muted-foreground">{k}</span>
    <span className="num truncate text-right">{children}</span>
  </div>
)
const Wait = ({ className }: { className?: string }) => <Shimmer className={cn('my-1.5 h-3.5 w-24', className)} />
const Head = ({ children }: { children: ReactNode }) => <div className="flex items-center gap-2.5 border-b border-foreground/10 px-4 py-3">{children}</div>

function BlockPeek({ height }: { height: number }) {
  const { live, clock, finalizedEpoch, clockOffsetMs } = useChain()
  const block = useOnce<ExplorerBlock | null>(`block:${height}`, async () => live.detail(height) ?? (await getBlockHeader(height)))
  const txs = useOnce(`block-txs:${height}`, () => getBlockTransactions(height, 40).then((r) => (r.indexedHeight >= height ? r.transactions : null)))
  const at = block ? (clock && block.slot != null ? (clock.genesisMs + block.slot * clock.slotMs + clockOffsetMs) / 1000 : block.timestamp) : null
  const people = (txs ?? []).filter((t) => !isOracleVote(t))
  return (
    <>
      <Head>
        <span className="num text-[15px] font-medium tracking-tight">Block #{height.toLocaleString('en-US')}</span>
        <span className="ml-auto text-xs text-muted-foreground">{at ? <TimeAgo timestamp={at} /> : null}</span>
      </Head>
      <div className="px-4 py-2.5">
        {block === undefined ? (
          <>
            <Wait />
            <Wait className="w-40" />
          </>
        ) : block === null ? (
          <p className="py-2 text-muted-foreground">This block could not be read.</p>
        ) : (
          <>
            <Line k="Made by">{block.proposer ? <span className="font-mono text-xs">{formatAddress(block.proposer, 8, 6)}</span> : 'Genesis'}</Line>
            {block.slot != null && <Line k="Slot">{block.slot.toLocaleString('en-US')}</Line>}
            <Line k="Finality">{height === 0 || (finalizedEpoch != null && block.epoch != null && block.epoch <= finalizedEpoch) ? 'Final' : 'Pending'}</Line>
          </>
        )}
        {txs === undefined ? (
          <Wait className="w-32" />
        ) : (
          txs && (
            <Line k="Transactions">
              {txs.length}
              {people.length ? `: ${[...new Set(people.map((t) => opLabel(t).toLowerCase()))].slice(0, 3).join(', ')}` : ''}
            </Line>
          )
        )}
      </div>
    </>
  )
}

function TxPeek({ hash }: { hash: string }) {
  const tx = useOnce<IndexedTx | null>(`tx:${hash}`, () => getIndexedTransaction(hash))
  return (
    <>
      <Head>
        <span className="text-[15px] font-medium tracking-tight">{tx ? opLabel(tx) : 'Transaction'}</span>
        {tx && <Pill tone={tx.status === 'failed' ? 'ask' : 'bid'}>{tx.status === 'failed' ? 'Failed' : 'Done'}</Pill>}
        <span className="ml-auto text-xs text-muted-foreground">{tx && <TimeAgo timestamp={tx.timestamp} />}</span>
      </Head>
      <div className="px-4 py-3">
        {tx === undefined ? (
          <>
            <Wait className="w-full" />
            <Wait className="w-40" />
          </>
        ) : tx === null ? (
          <p className="font-mono text-xs text-muted-foreground">{formatHash(hash)}</p>
        ) : (
          <>
            <p className="leading-relaxed text-muted-foreground">
              <Story tx={tx} who />
            </p>
            {tx.error && <p className="mt-2 text-xs leading-relaxed text-ask">{tx.error}</p>}
            <p className="num mt-2 text-xs text-muted-foreground">
              Block #{tx.block_height.toLocaleString('en-US')}
              {tx.fee && Number(tx.fee) > 0 ? ` · fee ${Number(tx.fee).toPrecision(2)} QRDX` : ''}
            </p>
          </>
        )}
      </div>
    </>
  )
}

function AddressPeek({ address }: { address: string }) {
  const token = useTokenMap().get(address.toLowerCase())
  return token ? <TokenPeek token={token} /> : <AccountPeek address={address} />
}

function TokenPeek({ token }: { token: NativeToken }) {
  const a = token.token_address
  const usd = usdOf(useUsdPrices([a]), a)
  const market = useSpotMarket(a)
  const line = useOnce(`spark:${market?.market ?? 'none'}:${a}`, async () => (market ? (await getCandles(market.market, '1h', 24)).map((c) => (market.base.toLowerCase() === a.toLowerCase() ? Number(c.close) : 1 / Number(c.close))) : []))
  return (
    <>
      <Head>
        <TokenAvatar address={a} symbol={token.symbol} size={28} />
        <span className="min-w-0">
          <span className="flex items-center gap-1 text-[15px] font-medium leading-tight tracking-tight">
            {token.symbol} <VerifiedMark address={a} />
          </span>
          <span className="block truncate text-xs text-muted-foreground">{token.name}</span>
        </span>
        <span className="ml-auto">
          <Sparkline points={line ?? []} />
        </span>
      </Head>
      <div className="px-4 py-2.5">
        <Line k="Price">
          {usd ? (
            <>
              {fmtUsd(Number(usd.price))} <span className={toneOf(usd.change24h)}>{fmtPct(usd.change24h)}</span>
            </>
          ) : (
            'No market'
          )}
        </Line>
        <Line k="Supply">{fmtCompact(token.total_supply)}</Line>
        {usd && <Line k="Market cap">{fmtCompact(Number(usd.price) * Number(token.total_supply), '$')}</Line>}
      </div>
    </>
  )
}

function AccountPeek({ address }: { address: string }) {
  const profile = useProfile('account', address)
  const mine = usePrivateName(address)
  const known = getKnownAddress(address)
  const kind = protocolKind(address)
  const balance = useOnce(`balance:${address}`, () => getAddressBalance(address))
  const last = useOnce<IndexedTx | null>(`last:${address}`, () => getAddressHistory(address, { limit: 1 }).then((p) => p.transactions[0] ?? null))
  const usd = usdOf(useUsdPrices(['QRDX']), 'QRDX')
  const name = mine ?? known?.name ?? profile?.profile.name ?? kind?.label
  return (
    <>
      <Head>
        <ProfileAvatar address={address} profile={known ? null : profile} size={28} fallbackImage={known?.image} />
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-medium leading-tight tracking-tight">{name ?? 'Account'}</span>
          <span className="block truncate font-mono text-[11px] text-muted-foreground">{formatAddress(address, 12, 8)}</span>
        </span>
      </Head>
      <div className="px-4 py-2.5">
        <Line k="QRDX">
          {balance === undefined ? (
            <Wait className="my-0.5 inline-block" />
          ) : balance === null ? (
            '—'
          ) : (
            <>
              {formatQrdx(balance, 4).replace(' QRDX', '')} {usd && Number(balance) > 0 && <span className="text-muted-foreground">{fmtUsd(Number(balance) * Number(usd.price))}</span>}
            </>
          )}
        </Line>
        {last === undefined ? (
          <Wait className="w-40" />
        ) : last ? (
          <div className="mt-1 border-t border-foreground/10 pt-2 text-xs leading-relaxed text-muted-foreground">
            <TimeAgo timestamp={last.timestamp} />: <Story tx={last} who={last.sender?.toLowerCase() !== address.toLowerCase()} />
          </div>
        ) : (
          <p className="py-1 text-xs text-muted-foreground">No transactions yet.</p>
        )}
        {kind && <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{kind.about}</p>}
      </div>
    </>
  )
}

