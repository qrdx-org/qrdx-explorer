'use client'

import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { AddressLink } from '@/components/explorer/common'
import { useTokenMap } from '@/components/explorer/data'
import { Panel, Row, TokenMark, fmtNum } from '@/components/explorer/ui'
import { Nothing, RollingNumber, Shimmer, Slider } from '@/components/motion'
import { VerifiedMark } from '@/components/profile/ProfileBits'
import type { TickerAuction } from '@/lib/qrdx/trading'
import { cn } from '@/lib/utils'

/** The node's own rule: twice the last sale, falling in a straight line to the floor; the opening price until there is one. */
function priceAfter(a: TickerAuction, sale: { price: number; time: number } | null, now: number) {
  const floor = Number(a.floor)
  if (!sale) return Math.max(Number(a.opening_price), floor)
  const start = Math.max(sale.price * 2, floor)
  return floor + (start - floor) * (Math.max(0, a.auction_seconds - Math.max(0, now - sale.time)) / a.auction_seconds)
}

/** One token may hold a name for good. What that costs now, what it would cost later, and whether a name is free. */
export function Tickers({ auction: a }: { auction: TickerAuction | null | undefined }) {
  const [now, setNow] = useState(0)
  useEffect(() => {
    const tick = () => setNow(Date.now() / 1000)
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [])
  if (a === undefined) return <Shimmer className="h-72 w-full rounded-xl" />
  if (!a)
    return (
      <Panel>
        <Nothing title="No auction here">This network’s node does not sell tickers.</Nothing>
      </Panel>
    )
  const last = a.last_sale ? { price: Number(a.last_sale.price), time: Number(a.last_sale.time) } : null
  const price = now ? priceAfter(a, last, now) : Number(a.price)
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Panel>
          <div className="p-5 sm:p-6">
            <div className="text-xs text-muted-foreground">A ticker costs, now</div>
            <div className="mt-2 text-[clamp(2.25rem,6vw,3.25rem)] font-medium leading-none tracking-[-0.04em]">
              <RollingNumber value={fmtNum(price, 2)} /> <span className="text-xl tracking-normal text-muted-foreground">QRDX</span>
            </div>
            <p className="mt-4 max-w-md text-[13px] leading-relaxed text-muted-foreground">
              Paid by the token’s maker, and burned. {last ? 'Every sale doubles the price, and it falls back to the floor from there.' : 'It stays here until the first sale. Each sale then doubles it, and it falls back to the floor from there.'}
            </p>
          </div>
          <div className="border-t">
            <Row k="Lowest it goes">
              {fmtNum(a.floor, 2)} QRDX <span className="text-muted-foreground">{Math.round(a.auction_seconds / 3600)} hours after a sale</span>
            </Row>
            <Row k="Last sold for">{last ? `${fmtNum(last.price, 2)} QRDX on ${new Date(last.time * 1000).toLocaleString()}` : 'None sold yet'}</Row>
            <Row k="Taken so far">{a.tickers.toLocaleString('en-US')}</Row>
          </div>
        </Panel>
        <NameCheck auction={a} />
      </div>
      <Later auction={a} price={price} />
    </div>
  )
}

/** The price after a sale, hour by hour. Drag along it. */
function Later({ auction: a, price }: { auction: TickerAuction; price: number }) {
  const hours = a.auction_seconds / 3600
  const [h, setH] = useState(Math.round(hours / 4))
  const sale = { price, time: 0 }
  const at = priceAfter(a, sale, h * 3600)
  const top = priceAfter(a, sale, 0)
  const y = (v: number) => 100 - (v / top) * 92
  const saved = 1 - at / top
  return (
    <Panel title="If someone bought one now" right="By the chain’s rule" bodyClassName="p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs text-muted-foreground">{h ? `The next one, ${h} hour${h === 1 ? '' : 's'} later` : 'The next one, straight after'}</div>
          <div className="mt-1.5 text-3xl font-medium tracking-[-0.03em]">
            <RollingNumber value={fmtNum(at, 2)} /> <span className="text-base tracking-normal text-muted-foreground">QRDX</span>
          </div>
        </div>
        <span className="num text-xs text-muted-foreground">{saved > 0.001 ? `${(saved * 100).toFixed(0)}% less than straight after` : 'twice what the last one paid'}</span>
      </div>
      <div className="relative mt-6 h-52" aria-hidden>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible">
          <path d={`M0 ${y(top)}L100 ${y(Number(a.floor))}L100 100L0 100Z`} className="fill-foreground/[0.05]" />
          <path d={`M0 ${y(top)}L${(h / hours) * 100} ${y(at)}L${(h / hours) * 100} 100L0 100Z`} className="fill-foreground/[0.08]" />
          <path d={`M0 ${y(top)}L100 ${y(Number(a.floor))}`} fill="none" stroke="currentColor" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute w-px bg-foreground/30" style={{ left: `${(h / hours) * 100}%`, top: `${y(at)}%`, bottom: 0 }} />
        <span className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-4 ring-card" style={{ left: `${(h / hours) * 100}%`, top: `${y(at)}%` }} />
      </div>
      <div className="mt-4">
        <Slider label="Hours after the sale" value={h} min={0} max={Math.round(hours)} step={1} onChange={setH} format={(v) => `${v} h`} />
      </div>
      <div className="num mt-3 flex justify-between text-xs text-muted-foreground">
        <span>the sale</span>
        <span>{Math.round(hours)} hours later</span>
      </div>
    </Panel>
  )
}

/** Whether a name can still be had, and which tokens already go by it without holding it. */
function NameCheck({ auction: a }: { auction: TickerAuction }) {
  const tokens = useTokenMap()
  const [text, setText] = useState('')
  const name = text.trim().toUpperCase()
  const valid = /^[A-Z0-9]{1,12}$/.test(name)
  const reserved = a.reserved.includes(name)
  const list = [...tokens.values()]
  const owner = list.find((t) => t.ticker?.toUpperCase() === name)
  const same = list.filter((t) => t.symbol.toUpperCase() === name && t !== owner)
  const free = valid && !reserved && !owner
  const taken = list.filter((t) => t.ticker)
  return (
    <Panel title="Is a name free" bodyClassName="p-5">
      <label className={cn('field flex h-12 items-center gap-3 rounded-xl px-4', name && (free ? '' : 'border-ask/50'))}>
        <input value={text} onChange={(e) => setText(e.target.value.slice(0, 16))} placeholder="MOON" aria-label="A ticker" spellCheck={false} autoCapitalize="characters" className="num w-full bg-transparent text-lg font-medium uppercase tracking-wide outline-none placeholder:text-muted-foreground/60" />
        {name && (free ? <Check className="h-5 w-5 text-bid" /> : <X className="h-5 w-5 text-ask" />)}
      </label>
      <div className="mt-3 min-h-[2.75rem] text-[13px] leading-relaxed text-muted-foreground" aria-live="polite">
        {!name ? (
          <>A token can be called anything, so its symbol proves nothing. A ticker does: one token holds it, and no other ever can.</>
        ) : !valid ? (
          <>A ticker is 1 to 12 letters and digits.</>
        ) : reserved ? (
          <>{name} is kept for the real thing and is never sold.</>
        ) : owner ? (
          <>
            Taken, by <AddressLink address={owner.token_address} />.
          </>
        ) : (
          <>
            <span className="text-foreground">{name} is free.</span> {same.length ? `${same.length} token${same.length === 1 ? '' : 's'} already use${same.length === 1 ? 's' : ''} it as a symbol; the maker of one could buy it.` : 'Make a token with this symbol to be able to buy it.'}
          </>
        )}
      </div>
      {same.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {same.slice(0, 6).map((t) => (
            <span key={t.token_address} className="inline-flex items-center gap-2 rounded-full border py-1 pl-1.5 pr-3 text-xs">
              <TokenMark symbol={t.symbol} size={20} /> <AddressLink address={t.token_address} /> <VerifiedMark address={t.token_address} />
            </span>
          ))}
        </div>
      )}
      <div className="mt-4 border-t pt-4">
        <div className="text-xs text-muted-foreground">Never sold</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {a.reserved.map((r) => (
            <button key={r} type="button" onClick={() => setText(r)} className="press num rounded-full border border-foreground/12 px-2.5 py-1 text-xs hover:border-foreground/40">
              {r}
            </button>
          ))}
        </div>
        {taken.length > 0 && (
          <>
            <div className="mt-4 text-xs text-muted-foreground">Taken</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {taken.map((t) => (
                <button key={t.token_address} type="button" onClick={() => setText(t.ticker!)} className="press num rounded-full border border-foreground/12 px-2.5 py-1 text-xs hover:border-foreground/40">
                  {t.ticker}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </Panel>
  )
}
