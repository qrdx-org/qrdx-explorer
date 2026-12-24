'use client'

import { useEffect, useMemo, useState } from 'react'
import { Trend, type TrendPoint } from '@/components/charts/Trend'
import { useActivity, reachOf } from '@/components/explorer/activity'
import { AddressLink, TimeAgo, TxLink } from '@/components/explorer/common'
import { Panel, Pill, Row, TokenMark, fmtCompact, fmtNum } from '@/components/explorer/ui'
import { Nothing, PillButton, RollingNumber, Segment, Shimmer, Slider, spotlight } from '@/components/motion'
import { isOracleVote, tradeLink, type IndexedTx } from '@/lib/qrdx/indexed'
import type { PerpMarketRow } from '@/lib/qrdx/trading'
import { cn } from '@/lib/utils'

const dollars = (v: string | number | null | undefined) => {
  const n = Number(v ?? NaN)
  return Number.isFinite(n) && n > 0 ? `$${fmtNum(n, n >= 1000 ? 2 : n >= 1 ? 3 : 6)}` : '–'
}
const pct = (v: number, digits = 4) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(digits)}%`
const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(s >= 3600 ? 2 : 1, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function useSeconds() {
  const [now, setNow] = useState(0)
  useEffect(() => {
    const tick = () => setNow(Date.now() / 1000)
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [])
  return now
}

interface Vote {
  tx: IndexedTx
  price: number
}

/** Each asset's price as the validators voted it, newest first, from the votes the index still lists on its first pages. */
function useVotes(): { votes: Map<string, Vote[]>; reach: string } {
  const a = useActivity()
  return useMemo(() => {
    const votes = new Map<string, Vote[]>()
    for (const tx of a.txs) {
      if (!isOracleVote(tx) || tx.status !== 'success') continue
      const prices = (tx.detail as { params?: { prices?: Record<string, string> } } | null)?.params?.prices ?? {}
      for (const [asset, p] of Object.entries(prices)) {
        if (asset.includes(':') || !(Number(p) > 0)) continue
        const list = votes.get(asset)
        if (list) list.push({ tx, price: Number(p) })
        else votes.set(asset, [{ tx, price: Number(p) }])
      }
    }
    return { votes, reach: reachOf(a) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.txs, a.since])
}

const lineOf = (votes: Vote[] | undefined): TrendPoint[] => (votes ?? []).map((v) => ({ t: v.tx.timestamp, v: v.price })).reverse()

/** Markets on where a price goes, with nothing delivered: what sets each price, and what holding a position costs. */
export function PerpMarkets({ rows, picked, onPick }: { rows: PerpMarketRow[] | null | undefined; picked: string | null; onPick: (id: string) => void }) {
  const { votes, reach } = useVotes()
  if (rows === undefined)
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Shimmer key={i} className="h-52 rounded-xl" />
        ))}
      </div>
    )
  if (!rows?.length)
    return (
      <Panel>
        <Nothing title={rows ? 'No perpetual markets yet' : 'Not known'}>{rows ? 'The first is listed by governance, or by anyone who funds one for their token.' : 'This network’s node does not list its perpetual markets.'}</Nothing>
      </Panel>
    )
  const market = rows.find((m) => m.market_id === picked) ?? rows[0]
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((m) => (
          <PerpCard key={m.market_id} market={m} line={lineOf(votes.get(m.base))} on={m === market} onPick={() => onPick(m.market_id)} />
        ))}
      </div>
      <PerpDetail key={market.market_id} market={market} votes={votes.get(market.base)} reach={reach} />
    </div>
  )
}

function PerpCard({ market: m, line, on, onPick }: { market: PerpMarketRow; line: TrendPoint[]; on: boolean; onPick: () => void }) {
  const [at, setAt] = useState<TrendPoint | null>(null)
  const moved = line.length > 1 ? line[line.length - 1].v / line[0].v - 1 : null
  return (
    <div onClick={onPick} onPointerMove={spotlight} className={cn('spot flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card transition-colors', on ? 'border-foreground/60' : 'hover:border-foreground/30')}>
      <div className="flex items-center gap-3 px-4 pt-4">
        <TokenMark symbol={m.base} size={32} />
        <button type="button" aria-pressed={on} className="min-w-0 flex-1 text-left">
          <span className="block text-sm font-medium leading-tight tracking-tight">
            {m.base}-{m.quote}
          </span>
          <span className="text-xs text-muted-foreground">{m.max_leverage ? `up to ${fmtNum(m.max_leverage, 0)}×` : 'perpetual'}</span>
        </button>
        {m.settled_price ? <Pill>Closed</Pill> : <span className="num text-xs text-muted-foreground">{at ? new Date(at.t * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : moved !== null ? pct(moved, 3) : ''}</span>}
      </div>
      <div className="px-4 pt-3 text-xl font-medium tracking-[-0.02em]">
        <RollingNumber value={dollars(at?.v ?? m.settled_price ?? m.oracle_price)} />
      </div>
      <Trend points={line} height={60} onHover={setAt} className="mt-3" />
      <div className="num flex justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
        <span>{Number(m.open_interest) > 0 ? `${fmtNum(m.open_interest, 3)} ${m.base} open` : 'nothing open'}</span>
        <span title="What one side pays the other each hour">{pct(Number(m.funding_rate ?? 0))} an hour</span>
      </div>
    </div>
  )
}

function PerpDetail({ market: m, votes, reach }: { market: PerpMarketRow; votes: Vote[] | undefined; reach: string }) {
  const line = useMemo(() => lineOf(votes), [votes])
  const [at, setAt] = useState<TrendPoint | null>(null)
  const now = useSeconds()
  const spot = m.oracle_source === 'spot'
  const oracle = Number(m.oracle_price ?? 0)
  const mark = Number(m.mark_price ?? 0)
  const funding = Number(m.funding_rate ?? 0)
  const next = Number(m.next_funding_time ?? 0)
  const every = next - Number(m.funding_time ?? 0)
  const left = now && next > now ? next - now : 0
  const link = tradeLink(`/perps/${m.base.toLowerCase()}/${m.quote.toLowerCase()}`)
  const lo = line.length ? Math.min(...line.map((p) => p.v)) : 0
  const hi = line.length ? Math.max(...line.map((p) => p.v)) : 0
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_372px]">
      <div className="space-y-6">
        <Panel>
          <div className="flex flex-wrap items-end justify-between gap-4 px-4 pt-5 sm:px-6">
            <div>
              <div className="text-xs text-muted-foreground">
                {m.base} {at ? `at ${new Date(at.t * 1000).toLocaleTimeString()}` : spot ? 'from its own pools' : 'as the validators vote it'}
              </div>
              <div className="mt-1 text-[clamp(1.75rem,4vw,2.5rem)] font-medium leading-none tracking-[-0.03em]">
                <RollingNumber value={dollars(at?.v ?? m.oracle_price)} />
              </div>
            </div>
            {link && !m.settled_price && (
              <PillButton arrow variant="outline" className="h-9 text-[13px]" onClick={() => window.open(link, '_blank', 'noopener')}>
                Trade it
              </PillButton>
            )}
          </div>
          {line.length > 1 ? (
            <>
              <Trend points={line} height={220} onHover={setAt} className="mt-6" />
              <div className="num flex flex-wrap justify-between gap-x-6 gap-y-1 border-t px-4 py-3 text-xs text-muted-foreground sm:px-6">
                <span>
                  {line.length.toLocaleString('en-US')} votes over {reach}
                </span>
                <span>
                  between {dollars(lo)} and {dollars(hi)}
                </span>
              </div>
            </>
          ) : (
            <Nothing title={spot ? 'Priced from its pools' : 'Reading the votes'} className="mt-4 border-t">
              {spot ? `This market follows the token’s own spot pools${m.spot_depth ? `, which hold ${fmtCompact(m.spot_depth, '$')} of depth` : ''}. What can be open is capped by that depth.` : null}
            </Nothing>
          )}
        </Panel>
        {!spot && (
          <Panel title="The latest votes" right={votes?.length ? 'Together they set it, weighted by stake' : undefined}>
            {!votes?.length
              ? [0, 1, 2].map((i) => <Shimmer key={i} className="mx-5 my-4 h-4" />)
              : votes.slice(0, 8).map((v, i) => {
                  const was = votes[i + 1]?.price
                  const by = was ? v.price - was : 0
                  return (
                    <div key={v.tx.tx_hash} data-row={`/tx/${v.tx.tx_hash}`} className="num flex items-center gap-4 border-b border-foreground/[0.07] px-4 py-2.5 text-[13px] transition-colors last:border-b-0 sm:px-5">
                      <span className="w-28 shrink-0 font-medium">{dollars(v.price)}</span>
                      <span className={cn('w-20 shrink-0 text-xs', by > 0 ? 'text-bid' : by < 0 ? 'text-ask' : 'text-muted-foreground')}>{by ? `${by > 0 ? '+' : '−'}${fmtNum(Math.abs(by), 3)}` : 'same'}</span>
                      <span className="hidden min-w-0 flex-1 truncate sm:block">{v.tx.sender && <AddressLink address={v.tx.sender} className="text-muted-foreground" />}</span>
                      <TxLink hash={v.tx.tx_hash} className="hidden text-muted-foreground md:block" />
                      <span className="ml-auto text-xs text-muted-foreground sm:ml-0 sm:w-16 sm:text-right">
                        <TimeAgo timestamp={v.tx.timestamp} />
                      </span>
                    </div>
                  )
                })}
          </Panel>
        )}
      </div>
      <div className="space-y-6">
        <Panel title="Right now">
          <Row k="Oracle price" hint="The price positions are meant to follow.">
            {dollars(m.oracle_price)}
          </Row>
          <Row k="Mark price" hint="The price profit, loss and liquidation are worked out at.">
            {dollars(m.mark_price)}
            {oracle > 0 && mark > 0 && <span className="ml-2 text-xs text-muted-foreground">{pct(mark / oracle - 1, 3)}</span>}
          </Row>
          <Row k="Funding" hint="What longs pay shorts when it is above zero, or shorts longs below it.">
            {pct(funding)} <span className="text-muted-foreground">{every === 3600 || !(every > 0) ? 'an hour' : `every ${clock(every)}`}</span>
          </Row>
          <Row k="Held for a year">{pct(every > 0 ? (funding * 31_536_000) / every : funding * 8760, 1)}</Row>
          {left > 0 && (
            <Row k="Next paid in">
              <RollingNumber value={clock(left)} />
            </Row>
          )}
          <Row k="Open now">{Number(m.open_interest) > 0 ? `${fmtNum(m.open_interest, 4)} ${m.base} (${fmtCompact(Number(m.open_interest) * mark, '$')})` : 'Nothing'}</Row>
          <Row k="Priced by">{spot ? 'Its spot pools' : 'The validators'}</Row>
          {spot && m.token && m.token !== 'QRDX' && (
            <Row k="The token">
              <AddressLink address={m.token} />
            </Row>
          )}
          {m.liquidity_vault && (
            <Row k="Quoted by">
              <AddressLink address={m.liquidity_vault} />
            </Row>
          )}
        </Panel>
        {!m.settled_price && mark > 0 && <WhatIf market={m} mark={mark} funding={funding * (every > 0 ? 86_400 / every : 24)} />}
      </div>
    </div>
  )
}

/**
 * What a position would take, by the chain's own rule for an isolated one: it is closed when
 * margin + size × (price − entry) falls below size × price × the maintenance rate.
 */
function WhatIf({ market: m, mark, funding }: { market: PerpMarketRow; mark: number; funding: number }) {
  const most = Math.max(1, Math.floor(Number(m.max_leverage ?? 1)))
  const [side, setSide] = useState<'long' | 'short'>('long')
  const [text, setText] = useState('1000')
  const [lev, setLev] = useState(Math.min(5, most))
  const size = Math.max(0, Number(text.replace(/,/g, '')) || 0)
  const rate = Number(m.maintenance_rate ?? 0)
  const s = side === 'long' ? 1 : -1
  const closed = Math.max(0, (mark * (1 - s / lev)) / (1 - s * rate))
  const away = closed / mark - 1
  const daily = size * funding * s
  return (
    <Panel title="What if you opened one" right="at the mark price" bodyClassName="p-4 sm:p-5">
      <Segment<'long' | 'short'>
        label="Direction"
        fill
        value={side}
        onChange={setSide}
        options={[
          { value: 'long', label: 'It goes up' },
          { value: 'short', label: 'It goes down' },
        ]}
      />
      <label className="field mt-4 flex h-11 items-center gap-2 rounded-xl px-3.5">
        <span className="text-xs text-muted-foreground">Size</span>
        <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, ''))} aria-label="Size in dollars" className="num w-full bg-transparent text-right text-[15px] font-medium outline-none" />
        <span className="text-xs text-muted-foreground">{m.quote}</span>
      </label>
      <div className="mt-5 flex items-baseline justify-between text-[13px]">
        <span className="text-muted-foreground">Leverage</span>
        <span className="num font-medium">{lev}×</span>
      </div>
      <Slider label="Leverage" value={lev} min={1} max={most} step={1} onChange={setLev} format={(v) => `${v}×`} marks={[1, Math.round(most / 4), Math.round(most / 2), most].filter((v, i, a) => v >= 1 && a.indexOf(v) === i)} />
      <dl className="num mt-5 space-y-2.5 border-t pt-4 text-[13px]">
        <Line k="You put up">{dollars(size / lev)}</Line>
        <Line k="That is">
          {fmtNum(size / mark, 5)} {m.base}
        </Line>
        <Line k="Closed by force at">
          {closed > 0 ? (
            <>
              {dollars(closed)} <span className="text-muted-foreground">({pct(away, 1)})</span>
            </>
          ) : (
            'never'
          )}
        </Line>
        <Line k={daily >= 0 ? 'Funding costs you' : 'Funding pays you'}>{size ? `$${fmtNum(Math.abs(daily), 2)} a day` : '–'}</Line>
      </dl>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">With its own margin, before fees, and with funding staying as it is now. Nothing is sent from here.</p>
    </Panel>
  )
}

const Line = ({ k, children }: { k: string; children: React.ReactNode }) => (
  <div className="flex justify-between gap-4">
    <dt className="text-muted-foreground">{k}</dt>
    <dd className="text-right font-medium">{children}</dd>
  </div>
)
