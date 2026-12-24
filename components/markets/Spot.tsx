'use client'

import { useMemo, useState } from 'react'
import { PriceChart } from '@/components/charts/PriceChart'
import { Sparkline } from '@/components/charts/Bars'
import { INK } from '@/components/explorer/common'
import { useSpotMarkets, useTokenMap, useUsdPrices, usdOf } from '@/components/explorer/data'
import { dollarsPaid, useLine } from '@/components/explorer/token-rows'
import { Panel, Table, TD, TH, fmtCompact, fmtNum, fmtPct, fmtUsd, toneOf } from '@/components/explorer/ui'
import { Nothing, PillButton, RollingNumber, Shimmer } from '@/components/motion'
import { TokenAvatar, VerifiedMark } from '@/components/profile/ProfileBits'
import { assetSymbol, isNativeAsset, tradeLink, type Ticker } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'
import { verifiedToken } from '@/lib/verified-tokens'
import { marketView, TradesPanel, useTrades, type MarketView } from './trades'

/** The side people count: a coin is priced in dollars, anything else in QRDX, else as the market has it. */
export function facing(t: Ticker): MarketView {
  const dollar = (a: string) => /^USD/.test(verifiedToken(a)?.symbol ?? '')
  if (dollar(t.quote)) return marketView(t, t.base)
  if (dollar(t.base)) return marketView(t, t.quote)
  return marketView(t, isNativeAsset(t.base) ? t.quote : t.base)
}

export const seg = (a: string) => (isNativeAsset(a) ? 'qrdx' : a.toLowerCase())

/** Every pair coins are swapped in: pick one to see its chart and its trades as they happen. */
export function SpotMarkets({ picked, onPick }: { picked: string | null; onPick: (market: string) => void }) {
  const markets = useSpotMarkets()
  const tokens = useTokenMap()
  const sym = (a: string) => assetSymbol(a, tokens)
  const views = useMemo(() => (markets ?? []).map(facing).sort((a, b) => b.trades - a.trades || Number(!!b.last) - Number(!!a.last)), [markets])
  const prices = useUsdPrices(views.map((v) => v.self))
  const view = views.find((v) => v.t.market === picked) ?? views[0]
  const trades = useTrades(view?.t.market)

  if (markets && !views.length)
    return (
      <Panel>
        <Nothing title="No markets yet">A market starts with the first pool or order for a pair of coins.</Nothing>
      </Panel>
    )
  const usd = view ? usdOf(prices, view.self) : null
  const link = view ? tradeLink(`/trade/${seg(view.self)}/${seg(view.other)}`) : null
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_372px]">
        <Panel>
          {view ? (
            <>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b px-4 py-4 sm:px-5">
                <span className="flex items-center gap-3">
                  <Pair view={view} sym={sym} size={34} />
                  <span>
                    <span className="flex items-center gap-1.5 text-lg font-medium leading-tight tracking-tight">
                      {sym(view.self)} <span className="text-muted-foreground">/ {sym(view.other)}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">{view.t.pools ? `${view.t.pools} pool${view.t.pools === 1 ? '' : 's'} and an order book` : 'an order book'}</span>
                  </span>
                </span>
                <span className="num">
                  <span className="block text-lg font-medium leading-tight">{view.last ? <RollingNumber value={fmtNum(view.last, 6)} /> : '–'}</span>
                  <span className="text-xs text-muted-foreground">{usd && dollarsPaid(view.t) === null ? `about ${fmtUsd(Number(usd.price))}` : sym(view.other)}</span>
                </span>
                <DayRange view={view} className="hidden min-w-[180px] flex-1 sm:block" />
                {link && (
                  <PillButton arrow variant="outline" className="h-9 text-[13px]" onClick={() => window.open(link, '_blank', 'noopener')}>
                    Trade it
                  </PillButton>
                )}
              </div>
              <PriceChart key={view.t.market} market={view.t.market} invert={!view.isBase} height={360} label={`1 ${sym(view.self)} in ${sym(view.other)}`} usd={{ base: view.self, quote: view.other, quoteSymbol: sym(view.other) }} />
            </>
          ) : (
            <Shimmer className="h-[470px] w-full" />
          )}
        </Panel>
        <TradesPanel view={view} symbol={view ? sym(view.self) : ''} against={view ? sym(view.other) : ''} trades={trades} />
      </div>

      {views.length > 0 && (
        <Panel title="All pairs" right="Pick one to see it above">
          <Table
            head={
              <>
                <th className={TH}>Pair</th>
                <th className={cn(TH, 'text-right')}>Price</th>
                <th className={cn(TH, 'text-right')}>A day</th>
                <th className={cn(TH, 'hidden text-right md:table-cell')}>Trend</th>
                <th className={cn(TH, 'hidden text-right sm:table-cell')}>Traded</th>
                <th className={cn(TH, 'hidden text-right lg:table-cell')}>Trades</th>
                <th className={cn(TH, 'hidden text-right lg:table-cell')}>Pools</th>
              </>
            }
          >
            {views.map((v) => (
              <PairRow
                key={v.t.market}
                view={v}
                sym={sym}
                on={v === view}
                usd={usdOf(prices, v.self)?.price}
                onPick={() => {
                  onPick(v.t.market)
                  document.getElementById('spot')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
                }}
              />
            ))}
          </Table>
        </Panel>
      )}
    </div>
  )
}

function Pair({ view, sym, size }: { view: MarketView; sym: (a: string) => string; size: number }) {
  return (
    <span className="flex shrink-0">
      <TokenAvatar address={isNativeAsset(view.self) ? null : view.self} symbol={sym(view.self)} size={size} />
      <span className="-ml-2.5 mt-auto rounded-full ring-2 ring-card">
        <TokenAvatar address={isNativeAsset(view.other) ? null : view.other} symbol={sym(view.other)} size={Math.round(size * 0.62)} />
      </span>
    </span>
  )
}

/** Where the price stands between the day's lowest and highest. */
function DayRange({ view, className }: { view: MarketView; className?: string }) {
  const [lo, hi, now] = [Number(view.low ?? 0), Number(view.high ?? 0), Number(view.last ?? 0)]
  if (!(hi > lo) || !now) return <span className={className} />
  const at = Math.min(100, Math.max(0, ((now - lo) / (hi - lo)) * 100))
  return (
    <span className={cn('num text-[11px] text-muted-foreground', className)}>
      <span className="relative block h-1 rounded-full bg-foreground/10">
        <span className="absolute top-1/2 h-3 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground transition-[left] duration-700 ease-out-expo" style={{ left: `${at}%` }} />
      </span>
      <span className="mt-2 flex justify-between">
        <span>{fmtNum(lo, 4)} lowest today</span>
        <span>{fmtNum(hi, 4)} highest</span>
      </span>
    </span>
  )
}

function PairRow({ view, sym, on, usd, onPick }: { view: MarketView; sym: (a: string) => string; on: boolean; usd?: string; onPick: () => void }) {
  const line = useLine(view.t, view.isBase)
  const paid = dollarsPaid(view.t) ?? (usd ? view.volume * Number(usd) : null)
  return (
    <tr onClick={onPick} className={cn('cursor-pointer border-b border-foreground/[0.07] transition-colors last:border-b-0 hover:bg-foreground/[0.03]', on && 'bg-foreground/[0.04]')}>
      <td className={cn(TD, 'py-3')}>
        <span className="flex items-center gap-3">
          <Pair view={view} sym={sym} size={28} />
          <button type="button" aria-pressed={on} className={cn(INK, 'flex items-center gap-1 text-left font-medium')}>
            {sym(view.self)}
            <VerifiedMark address={view.self} /> <span className="font-normal text-muted-foreground">/ {sym(view.other)}</span>
          </button>
        </span>
      </td>
      <td className={cn(TD, 'whitespace-nowrap text-right')}>{view.last ? fmtNum(view.last, 6) : <span className="text-muted-foreground">none yet</span>}</td>
      <td className={cn(TD, 'text-right', toneOf(view.change))}>{view.change != null ? fmtPct(view.change) : <span className="text-muted-foreground">–</span>}</td>
      <td className={cn(TD, 'hidden md:table-cell')}>
        <Sparkline points={(line ?? []).map((p) => p.v)} up={view.change == null || view.change === 0 ? undefined : view.change > 0} className="ml-auto" />
      </td>
      <td className={cn(TD, 'hidden whitespace-nowrap text-right sm:table-cell')}>{view.volume ? paid != null ? fmtCompact(paid, '$') : `${fmtCompact(view.volume)} ${sym(view.self)}` : <span className="text-muted-foreground">–</span>}</td>
      <td className={cn(TD, 'hidden text-right lg:table-cell')}>{view.trades ? view.trades.toLocaleString('en-US') : <span className="text-muted-foreground">–</span>}</td>
      <td className={cn(TD, 'hidden text-right lg:table-cell')}>{view.t.pools ?? 0}</td>
    </tr>
  )
}
