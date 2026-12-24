'use client'

import { useEffect, useRef, useState } from 'react'
import { TimeAgo } from '@/components/explorer/common'
import { Panel, fmtNum } from '@/components/explorer/ui'
import { Nothing, Shimmer } from '@/components/motion'
import { inv, n18 } from '@/lib/math/decimal'
import { getTrades, type MarketTrade, type Ticker } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'

/** A market seen from one of its two assets: its price in the other, its volume in its own units. */
export interface MarketView {
  t: Ticker
  /** The asset it is seen from is the market's own base. */
  isBase: boolean
  self: string
  other: string
  last: string | null
  high: string | null
  low: string | null
  /** Per cent over 24 hours, in the other asset. */
  change: number | null
  volume: number
  trades: number
}

export function marketView(t: Ticker, from: string): MarketView {
  const isBase = t.base.toLowerCase() === from.toLowerCase()
  const price = (x: string | null | undefined) => (x && Number(x) > 0 ? (isBase ? n18(x) : inv(n18(x))) : null)
  const last = price(t.last_price) ?? price(t.amm_price)
  const open = price(t.open_24h)
  return {
    t,
    isBase,
    self: isBase ? t.base : t.quote,
    other: isBase ? t.quote : t.base,
    last,
    // Seen from the other side, the highest price is the lowest one turned over.
    high: price(isBase ? t.high_24h : t.low_24h),
    low: price(isBase ? t.low_24h : t.high_24h),
    change: last && open && Number(open) > 0 ? (Number(last) / Number(open) - 1) * 100 : null,
    volume: Number(isBase ? n18(t.volume_24h) : n18(t.quote_volume_24h)),
    trades: t.trades_24h,
  }
}

/** A market's newest trades, asked every four seconds while the page is looked at. Null until the first answer. */
export function useTrades(market: string | null | undefined): MarketTrade[] | null {
  const [got, setGot] = useState<{ market: string; trades: MarketTrade[] } | null>(null)
  useEffect(() => {
    if (!market) return
    let live = true
    const read = () =>
      getTrades(market, 100).then(
        (trades) => live && setGot({ market, trades }),
        () => live && setGot((g) => (g?.market === market ? g : { market, trades: [] }))
      )
    void read()
    const t = setInterval(() => !document.hidden && void read(), 4000)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [market])
  return got && got.market === market ? got.trades : null
}

/** A market's trades as they come in. The bar behind each is its size next to the largest here. */
export function TradesPanel({ view, symbol, against, trades, className }: { view: MarketView | undefined; symbol: string; against: string; trades: MarketTrade[] | null; className?: string }) {
  // Only what arrived after the first reading lights up.
  const first = useRef<{ market: string; seq: number } | null>(null)
  if (view && trades?.length && first.current?.market !== view.t.market) first.current = { market: view.t.market, seq: trades[0].seq }
  const biggest = Math.max(1e-18, ...(trades ?? []).map((t) => Number(view?.isBase ? t.amount : t.quote_amount)))
  return (
    <Panel title="Trades" right={view ? `against ${against}` : undefined} className={cn('flex flex-col', className)} bodyClassName="relative min-h-[300px] flex-1">
      <div className="absolute inset-0 overflow-y-auto">
        {!trades ? (
          <div className="space-y-4 p-5">
            {Array.from({ length: 9 }, (_, i) => (
              <Shimmer key={i} className="h-4 w-full" />
            ))}
          </div>
        ) : !trades.length || !view ? (
          <Nothing title="None yet" />
        ) : (
          trades.map((t) => {
            const buy = view.isBase === (t.side === 'buy')
            const amount = view.isBase ? n18(t.amount) : n18(t.quote_amount)
            return (
              <div
                key={t.seq}
                {...(t.tx_hash ? { 'data-row': `/tx/${t.tx_hash}` } : {})}
                title={`${t.venue === 'amm' ? 'Through a pool' : 'On the order book'}, ${new Date(t.block_time * 1000).toLocaleString()}`}
                className={cn('num relative grid grid-cols-[1fr_1fr_76px] gap-2 px-4 py-[7px] text-xs transition-colors sm:px-5', first.current && t.seq > first.current.seq && 'flash-in')}
              >
                <span aria-hidden className={cn('absolute inset-y-px right-0', buy ? 'bg-bid/10' : 'bg-ask/10')} style={{ width: `${(Number(amount) / biggest) * 100}%` }} />
                <span className={cn('relative', buy ? 'text-bid' : 'text-ask')}>{fmtNum(view.isBase ? n18(t.price) : inv(n18(t.price)), 6)}</span>
                <span className="relative text-right">
                  {fmtNum(amount, 2)} <span className="text-muted-foreground">{symbol}</span>
                </span>
                <span className="relative text-right text-muted-foreground">
                  <TimeAgo timestamp={Math.floor(t.block_time)} />
                </span>
              </div>
            )
          })
        )}
      </div>
    </Panel>
  )
}
