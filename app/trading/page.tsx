'use client'

import { useState } from 'react'
import { facing, SpotMarkets } from '@/components/markets/Spot'
import { PerpMarkets } from '@/components/markets/Perps'
import { Tickers } from '@/components/markets/Tickers'
import { Traders } from '@/components/markets/Traders'
import { Vaults } from '@/components/markets/Vaults'
import { useSpotMarkets, useUsdPrices, usdOf } from '@/components/explorer/data'
import { dollarsPaid } from '@/components/explorer/token-rows'
import { usePolled } from '@/components/explorer/hooks'
import { useTab } from '@/components/explorer/useTab'
import { fmtCompact, fmtNum } from '@/components/explorer/ui'
import { LineTabs, PageHeader, PillButton, Stats, WRAP } from '@/components/motion'
import { tradeLink } from '@/lib/qrdx/indexed'
import { getPerpMarkets, getTickerAuction } from '@/lib/qrdx/trading'
import { cn } from '@/lib/utils'

const TABS = ['spot', 'perps', 'traders', 'vaults', 'tickers'] as const

/** The exchange that is part of the chain: its pairs, its perpetuals, who trades them, and the names tokens can buy. */
export default function MarketsPage() {
  const [tab, setTab] = useTab<(typeof TABS)[number]>(TABS)
  const [pair, setPair] = useState<string | null>(null)
  const [perp, setPerp] = useState<string | null>(null)
  const spot = useSpotMarkets()
  const perps = usePolled(() => getPerpMarkets(), 5000)
  const auction = usePolled(() => getTickerAuction(), 15_000)

  const views = (spot ?? []).map(facing)
  const prices = useUsdPrices(views.map((v) => v.self))
  const traded = views.reduce((s, v) => s + (dollarsPaid(v.t) ?? v.volume * Number(usdOf(prices, v.self)?.price ?? 0)), 0)
  const trades = views.reduce((s, v) => s + v.trades, 0)
  const pools = (spot ?? []).reduce((s, m) => s + (m.pools ?? 0), 0)
  const rows = perps.loading && !perps.data ? undefined : perps.data
  const open = (rows ?? []).reduce((s, m) => s + Number(m.open_interest ?? 0) * Number(m.mark_price ?? 0), 0)
  const site = tradeLink('/')

  return (
    <div>
      <PageHeader
        eyebrow="Markets"
        title={[{ text: 'An exchange inside' }, { text: 'the chain', serif: true }]}
        text="Orders, pools and positions are kept by the chain itself, so every trade below is a transaction you can open."
        actions={
          site && (
            <PillButton arrow onClick={() => window.open(site, '_blank', 'noopener')}>
              Open Trade
            </PillButton>
          )
        }
      >
        <Stats
          items={[
            { label: 'Pairs', value: spot ? spot.length.toLocaleString('en-US') : '…', sub: spot ? `${pools} pool${pools === 1 ? '' : 's'} between them` : 'reading' },
            { label: 'Traded today', value: spot ? (traded ? fmtCompact(traded, '$') : '–') : '…', sub: spot ? `in ${trades.toLocaleString('en-US')} trades` : undefined },
            { label: 'Perpetuals', value: rows ? rows.filter((m) => !m.settled_price).length.toLocaleString('en-US') : rows === undefined ? '…' : '–', sub: rows ? (open ? `${fmtCompact(open, '$')} open` : 'nothing open now') : undefined },
            { label: 'A ticker', value: auction.data ? fmtNum(auction.data.price, 1) : auction.loading ? '…' : '–', sub: auction.data ? 'QRDX, burned when it sells' : undefined },
          ]}
        />
      </PageHeader>
      <div className={cn(WRAP, 'pb-20')} id="spot">
        <div className="frost sticky top-14 z-20 -mx-4 border-b px-3 sm:-mx-8 sm:px-7">
          <LineTabs
            tabs={[
              { id: 'spot', label: 'Pairs', count: spot?.length || undefined },
              { id: 'perps', label: 'Perpetuals', count: rows?.length || undefined },
              { id: 'traders', label: 'Traders' },
              { id: 'vaults', label: 'Vaults' },
              { id: 'tickers', label: 'Tickers' },
            ]}
            value={tab}
            onChange={setTab}
            label="Parts of the exchange"
            className="h-12"
          />
        </div>
        <div key={tab} className="rise-in mt-6">
          {tab === 'spot' && <SpotMarkets picked={pair} onPick={setPair} />}
          {tab === 'perps' && <PerpMarkets rows={rows} picked={perp} onPick={setPerp} />}
          {tab === 'traders' && <Traders />}
          {tab === 'vaults' && <Vaults />}
          {tab === 'tickers' && <Tickers auction={auction.loading && !auction.data ? undefined : auction.data} />}
        </div>
      </div>
    </div>
  )
}
