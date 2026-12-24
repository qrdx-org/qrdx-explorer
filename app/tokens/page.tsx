'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowDown, LayoutGrid, Rows3, Search } from 'lucide-react'
import { Sparkline } from '@/components/charts/Bars'
import { INK, StarButton } from '@/components/explorer/common'
import { useTokenMap } from '@/components/explorer/data'
import { byStanding, useLine, useTokenRows, type TokenRow } from '@/components/explorer/token-rows'
import { TokenCard } from '@/components/explorer/TokenCard'
import { Panel, Pill, Table, TD, TH, fmtCompact, fmtNum, fmtPct, fmtUsd, toneOf } from '@/components/explorer/ui'
import { Nothing, PageHeader, PillButton, Segment, Shimmer, Stats, WRAP } from '@/components/motion'
import { TokenAvatar, VerifiedMark } from '@/components/profile/ProfileBits'
import { assetSymbol, tradeLink } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'verified' | 'traded' | 'fixed'
type Column = 'standing' | 'price' | 'change' | 'volume' | 'cap' | 'supply' | 'age'

const BY: Record<Exclude<Column, 'standing'>, (r: TokenRow) => number> = {
  price: (r) => Number(r.usd?.price ?? 0),
  change: (r) => r.change ?? -Infinity,
  volume: (r) => r.paid ?? r.trades / 1e9,
  cap: (r) => r.cap ?? 0,
  supply: (r) => Number(r.token.total_supply),
  age: (r) => r.token.created_height,
}

/** Every coin on the chain: its price, its day, and how much of it there is and could be. */
export default function TokensPage() {
  const { rows, ready } = useTokenRows({ native: true })
  const tokens = useTokenMap()
  const [text, setText] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<{ by: Column; up: boolean }>({ by: 'standing', up: false })
  const [look, setLook] = useState<'list' | 'cards'>('list')

  const q = text.trim().toLowerCase()
  const shown = useMemo(() => {
    const list = rows.filter((r) => {
      const t = r.token
      if (q && !`${t.symbol} ${t.name} ${t.token_address}`.toLowerCase().includes(q)) return false
      return filter === 'all' || (filter === 'verified' ? r.verified : filter === 'traded' ? r.trades > 0 : t.token_address !== 'QRDX' && !t.mint_authority)
    })
    if (sort.by === 'standing') return list.sort(byStanding)
    const f = BY[sort.by]
    return list.sort((a, b) => (sort.up ? f(a) - f(b) : f(b) - f(a)))
  }, [rows, q, filter, sort])

  const head = (by: Column, label: string, className?: string) => (
    <th className={cn(TH, 'text-right', className)} aria-sort={sort.by === by ? (sort.up ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => setSort((s) => (s.by !== by ? { by, up: false } : s.up ? { by: 'standing', up: false } : { by, up: true }))} className={cn('relative uppercase tracking-[0.1em] hover:text-foreground', sort.by === by && 'text-foreground')}>
        {label}
        <ArrowDown className={cn('absolute -left-4 top-1/2 h-3 w-3 -translate-y-1/2 transition-[transform,opacity] duration-300', sort.by !== by && 'opacity-0', sort.up && sort.by === by && 'rotate-180')} />
      </button>
    </th>
  )

  const own = rows.filter((r) => r.token.token_address !== 'QRDX')
  const traded = own.reduce((s, r) => s + (r.paid ?? 0), 0)
  const trades = own.reduce((s, r) => s + r.trades, 0)
  const launch = tradeLink('/launch')

  return (
    <div>
      <PageHeader
        eyebrow="Tokens"
        title={[{ text: 'Every coin, and who' }, { text: 'controls it', serif: true }]}
        text="Tokens here are kept by the chain itself, so it can say what each issuer may still do: make more, freeze it, or nothing at all."
        actions={
          launch && (
            <PillButton arrow onClick={() => window.open(launch, '_blank', 'noopener')}>
              Make one
            </PillButton>
          )
        }
      >
        <Stats
          items={[
            { label: 'Tokens', value: ready ? own.length.toLocaleString('en-US') : '…', sub: 'and QRDX itself' },
            { label: 'Verified', value: ready ? own.filter((r) => r.verified).length.toLocaleString('en-US') : '…', sub: 'checked by QRDX to be what they say' },
            { label: 'Trades today', value: ready ? trades.toLocaleString('en-US') : '…', sub: `on ${new Set(own.map((r) => r.market?.market).filter(Boolean)).size} markets` },
            { label: 'Traded today', value: ready ? (traded ? fmtCompact(traded, '$') : '–') : '…', sub: 'where there is a dollar price' },
          ]}
        />
      </PageHeader>
      <div className={cn(WRAP, 'space-y-5 py-8')}>
        <div className="flex flex-wrap items-center gap-3">
          <label className="field flex h-10 w-full items-center gap-2.5 rounded-full px-4 sm:w-72">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, symbol or address" aria-label="Find a token" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
          </label>
          <Segment<Filter>
            label="Which tokens"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'verified', label: 'Verified' },
              { value: 'traded', label: 'Traded today' },
              { value: 'fixed', label: 'Fixed supply' },
            ]}
          />
          <div className="ml-auto">
            <Segment<'list' | 'cards'>
              label="Show as"
              value={look}
              onChange={setLook}
              options={[
                { value: 'list', label: 'List', icon: <Rows3 className="h-3.5 w-3.5" /> },
                { value: 'cards', label: 'Cards', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
              ]}
            />
          </div>
        </div>
        {!ready ? (
          <Panel>
            <div className="space-y-5 p-5">
              {[100, 92, 96].map((w) => (
                <Shimmer key={w} className="h-9" style={{ width: `${w}%` }} />
              ))}
            </div>
          </Panel>
        ) : !shown.length ? (
          <Panel>
            <Nothing
              title="None like that"
              action={
                <PillButton
                  variant="outline"
                  className="h-9 text-[13px]"
                  onClick={() => {
                    setText('')
                    setFilter('all')
                  }}
                >
                  Show them all
                </PillButton>
              }
            />
          </Panel>
        ) : look === 'cards' ? (
          <div className="rise-in grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((r) => (
              <TokenCard key={r.token.token_address} row={r} />
            ))}
          </div>
        ) : (
          <Panel className="rise-in">
            <Table
              head={
                <>
                  <th className={TH}>Token</th>
                  {head('price', 'Price')}
                  {head('change', 'A day', 'hidden sm:table-cell')}
                  <th className={cn(TH, 'hidden text-right md:table-cell')}>Trend</th>
                  {head('volume', 'Traded', 'hidden sm:table-cell')}
                  {head('cap', 'All of it', 'hidden lg:table-cell')}
                  {head('supply', 'Supply', 'hidden lg:table-cell')}
                  <th className={cn(TH, 'w-10')}>
                    <span className="sr-only">Star</span>
                  </th>
                </>
              }
            >
              {shown.map((r) => (
                <TokenLine key={r.token.token_address} row={r} unit={r.other ? assetSymbol(r.other, tokens) : ''} />
              ))}
            </Table>
          </Panel>
        )}
      </div>
    </div>
  )
}

function TokenLine({ row, unit }: { row: TokenRow; unit: string }) {
  const { token: t, usd, last, change } = row
  const native = t.token_address === 'QRDX'
  const line = useLine(row.market, row.isBase)
  const max = Number(t.max_supply ?? 0)
  return (
    <tr data-row={row.href} className="border-b border-foreground/[0.07] transition-colors last:border-b-0">
      <td className={cn(TD, 'py-3')}>
        <span className="flex items-center gap-3">
          <TokenAvatar address={native ? null : t.token_address} symbol={t.symbol} size={32} />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 font-medium">
              {native ? (
                t.symbol
              ) : (
                <Link href={row.href} data-peek={`address:${t.token_address}`} className={INK}>
                  {t.symbol}
                </Link>
              )}
              <VerifiedMark address={t.token_address} />
              {row.copy && (
                <Pill tone="warn" title="It uses a verified token’s name without being it">
                  Not the verified one
                </Pill>
              )}
            </span>
            <span className="block max-w-[14rem] truncate text-xs text-muted-foreground">{t.name}</span>
          </span>
        </span>
      </td>
      <td className={cn(TD, 'whitespace-nowrap text-right')}>
        {usd ? (
          fmtUsd(Number(usd.price))
        ) : last ? (
          <>
            {fmtNum(last, 6)} <span className="text-muted-foreground">{unit}</span>
          </>
        ) : (
          <span className="text-muted-foreground">no market</span>
        )}
        {change != null && <span className={cn('block text-xs sm:hidden', toneOf(change))}>{fmtPct(change)}</span>}
      </td>
      <td className={cn(TD, 'hidden text-right sm:table-cell', toneOf(change))}>{change != null ? fmtPct(change) : <span className="text-muted-foreground">–</span>}</td>
      <td className={cn(TD, 'hidden md:table-cell')}>
        <Sparkline points={(line ?? []).map((p) => p.v)} up={change == null || change === 0 ? undefined : change > 0} className="ml-auto" />
      </td>
      <td className={cn(TD, 'hidden whitespace-nowrap text-right sm:table-cell')}>
        {row.trades ? (
          <>
            {row.paid != null ? fmtCompact(row.paid, '$') : fmtCompact(row.volume)}
            <span className="block text-xs text-muted-foreground">{row.trades.toLocaleString('en-US')} trades</span>
          </>
        ) : (
          <span className="text-muted-foreground">–</span>
        )}
      </td>
      <td className={cn(TD, 'hidden text-right lg:table-cell')}>{row.cap != null ? fmtCompact(row.cap, '$') : <span className="text-muted-foreground">–</span>}</td>
      <td className={cn(TD, 'hidden whitespace-nowrap text-right lg:table-cell')}>
        {native ? (
          <span className="text-muted-foreground">–</span>
        ) : (
          <>
            {fmtCompact(t.total_supply)}
            <span className="block text-xs text-muted-foreground">{max ? `of ${fmtCompact(max)}` : t.mint_authority ? 'no limit' : 'fixed'}</span>
          </>
        )}
      </td>
      <td className={cn(TD, 'pl-0')}>{!native && <StarButton kind="address" id={t.token_address} label={t.symbol} compact />}</td>
    </tr>
  )
}
