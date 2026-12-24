'use client'

import { useMemo } from 'react'
import { Bars, type Bar } from '@/components/charts/Bars'
import { AddressLink } from '@/components/explorer/common'
import { spanWords, stretches } from '@/components/explorer/activity'
import { Meter } from '@/components/explorer/ui'
import { Shimmer } from '@/components/motion'
import { opLabel } from '@/lib/ops'
import { accountId } from '@/lib/qrdx/account-id'
import { isAccountAddress } from '@/lib/qrdx/accounts'
import { isOracleVote, type IndexedTx, type NativeToken } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'

const signed = (t: IndexedTx) => !!t.roles?.includes('sender')

/** A key to what a chart's shades stand for. */
export function Legend({ items }: { items: { className: string; label: string }[] }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className={cn('h-2 w-2 rounded-[2px]', i.className)} />
          {i.label}
        </span>
      ))}
    </span>
  )
}

export const ACTIVITY_LEGEND = [
  { className: 'bg-foreground/80', label: 'It signed' },
  { className: 'bg-foreground/30', label: 'Others did' },
  { className: 'bg-ask', label: 'Failed' },
]

/**
 * What the account took part in, over as much of its past as was read: all of it when `complete`,
 * otherwise back to the oldest row. Choosing a bar opens the list there.
 */
export function AccountActivity({ history, complete, height = 150, onPick }: { history: IndexedTx[] | null; complete: boolean; height?: number; onPick?: (start: { cursor: string; label: string }) => void }) {
  const chart = useMemo(() => {
    if (!history?.length) return null
    const since = history[history.length - 1].timestamp
    const { step, first, last, clock } = stretches(since, 40, complete)
    const people = history.filter((t) => !isOracleVote(t) && t.kind !== 'genesis')
    const at = new Map<number, [number, number, number]>()
    for (const t of people) {
      const k = Math.floor(t.timestamp / step)
      const c = at.get(k) ?? [0, 0, 0]
      c[t.status === 'failed' ? 2 : signed(t) ? 0 : 1]++
      at.set(k, c)
    }
    const n = last - first + 1
    const bars: Bar[] = Array.from({ length: Math.max(0, n) }, (_, i) => {
      const k = first + i
      const [a, b, c] = at.get(k) ?? [0, 0, 0]
      const sum = a + b + c
      return {
        key: k,
        values: [
          { value: a, className: 'bg-foreground/80', label: 'It signed' },
          { value: b, className: 'bg-foreground/30', label: 'Others did' },
          { value: c, className: 'bg-ask', label: 'Failed' },
        ],
        tooltip: `${clock(k * step)} · ${sum} transaction${sum === 1 ? '' : 's'}${b ? `, ${b} by others` : ''}${c ? `, ${c} failed` : ''}`,
        tick: i % Math.max(1, Math.round(n / 4)) === 0 && i < n - 4 ? clock(k * step) : undefined,
      }
    })
    return { bars, step, since, count: people.length, people }
  }, [history, complete])

  if (!history) return <Shimmer className="w-full" style={{ height: height + 42 }} />
  if (!chart?.count) return <p className="flex items-center justify-center text-[13px] text-muted-foreground" style={{ height: height + 42 }}>{history.length ? 'Only price votes lately, which are left out here.' : 'Nothing has happened here yet.'}</p>
  return (
    <Bars
      bars={chart.bars}
      height={height}
      onPick={
        onPick
          ? (k) => {
              const end = (Number(k) + 1) * chart.step
              const newest = chart.people.find((t) => t.timestamp < end)
              if (newest) onPick({ cursor: `${newest.block_height + 1}:0`, label: new Date(newest.timestamp * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) })
            }
          : undefined
      }
      caption={
        <>
          {complete ? 'Since it was first used' : `Its last ${chart.count.toLocaleString('en-US')} transactions`}, {spanWords(chart.step).replace(/^1(\.0)? (\w+?)s?$/, 'a $2').replace('60 minutes', 'an hour')} a bar
        </>
      }
    />
  )
}

/** Who the account deals with and what it does most, counted in what was read. */
export function AccountHabits({ address, history, tokens }: { address: string; history: IndexedTx[] | null; tokens: Map<string, NativeToken> }) {
  const { peers, ops } = useMemo(() => {
    const me = accountId(address)
    const peers = new Map<string, { address: string; n: number }>()
    const ops = new Map<string, number>()
    for (const t of history ?? []) {
      if (isOracleVote(t) || t.kind === 'genesis') continue
      ops.set(opLabel(t), (ops.get(opLabel(t)) ?? 0) + 1)
      const seen = new Set<string>()
      for (const a of [t.sender, t.target]) {
        if (!isAccountAddress(a) || tokens.has(a.toLowerCase())) continue
        const id = accountId(a)
        if (id === me || seen.has(id)) continue
        seen.add(id)
        const p = peers.get(id)
        // The longer form names the account better than its short key.
        peers.set(id, { address: p && p.address.length >= a.length ? p.address : a, n: (p?.n ?? 0) + 1 })
      }
    }
    return { peers: [...peers.values()].sort((a, b) => b.n - a.n).slice(0, 5), ops: [...ops.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5) }
  }, [address, history, tokens])
  if (!history) return <div className="space-y-4 p-5">{Array.from({ length: 5 }, (_, i) => <Shimmer key={i} className="h-5" style={{ width: `${100 - i * 14}%` }} />)}</div>
  if (!ops.length) return <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">Nothing to count yet.</p>
  return (
    <div className="p-4 sm:p-5">
      <div className="space-y-3">
        {ops.map(([k, n]) => (
          <div key={k} className="text-[13px]">
            <div className="flex justify-between gap-3">
              <span className="truncate">{k}</span>
              <span className="num text-muted-foreground">{n.toLocaleString('en-US')}</span>
            </div>
            <Meter value={n / ops[0][1]} className="mt-1.5" />
          </div>
        ))}
      </div>
      {peers.length > 0 && (
        <div className="mt-5 border-t pt-4">
          <p className="mb-1.5 text-xs text-muted-foreground">Deals most with</p>
          {peers.map((p) => (
            <div key={p.address} className="flex items-center justify-between gap-3 py-1.5 text-[13px]">
              <AddressLink address={p.address} avatar />
              <span className="num shrink-0 text-muted-foreground">{p.n}×</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
