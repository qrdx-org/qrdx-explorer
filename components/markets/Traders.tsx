'use client'

import { useState } from 'react'
import { AddressLink } from '@/components/explorer/common'
import { usePolled } from '@/components/explorer/hooks'
import { Panel, Table, TD, TH, fmtCompact } from '@/components/explorer/ui'
import { Nothing, Segment, Shimmer } from '@/components/motion'
import { getLeaderboard } from '@/lib/qrdx/trading'
import { cn } from '@/lib/utils'

type Span = 'day' | 'week' | 'month' | 'all'
const SPANS: { value: Span; label: string; words: string }[] = [
  { value: 'day', label: 'Day', words: 'in the last day' },
  { value: 'week', label: 'Week', words: 'in the last week' },
  { value: 'month', label: 'Month', words: 'in the last month' },
  { value: 'all', label: 'All time', words: 'yet' },
]

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtCompact(Math.abs(n), '$')}`

/** Who trades perpetuals here, by what they closed with or by how much they moved. */
export function Traders() {
  const [span, setSpan] = useState<Span>('week')
  const [metric, setMetric] = useState<'pnl' | 'volume'>('pnl')
  const board = usePolled(() => getLeaderboard(span, metric), 60_000, [span, metric])
  const rows = board.data
  const most = Math.max(1e-9, ...(rows ?? []).map((r) => Math.abs(metric === 'pnl' ? r.pnl : r.volume)))
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <Segment<'pnl' | 'volume'>
          label="Ranked by"
          value={metric}
          onChange={setMetric}
          options={[
            { value: 'pnl', label: 'Profit' },
            { value: 'volume', label: 'Volume' },
          ]}
        />
        <Segment<Span> label="Over" quiet value={span} onChange={setSpan} options={SPANS} />
      </div>
      {board.loading && !rows ? (
        <div className="space-y-5 p-5">
          {[100, 94, 97, 90].map((w) => (
            <Shimmer key={w} className="h-6" style={{ width: `${w}%` }} />
          ))}
        </div>
      ) : !rows ? (
        <Nothing title="Not known">This network’s node keeps no ranking of its traders.</Nothing>
      ) : !rows.length ? (
        <Nothing title={`No one has traded perpetuals ${SPANS.find((s) => s.value === span)!.words}`}>The first trade puts an account on this list, with what it closed with after fees.</Nothing>
      ) : (
        <Table
          head={
            <>
              <th className={cn(TH, 'w-12')}>#</th>
              <th className={TH}>Account</th>
              <th className={cn(TH, 'text-right')}>Closed with</th>
              <th className={cn(TH, 'hidden text-right sm:table-cell')}>Volume</th>
              <th className={cn(TH, 'hidden text-right md:table-cell')}>Trades</th>
            </>
          }
        >
          {rows.map((r, i) => (
            <tr key={r.account} data-row={`/address/${r.account}?tab=trading`} className="border-b border-foreground/[0.07] transition-colors last:border-b-0">
              <td className={cn(TD, 'text-muted-foreground')}>{i + 1}</td>
              <td className={cn(TD, 'relative py-3')}>
                <AddressLink address={r.account} avatar />
                <span aria-hidden className="absolute bottom-0 left-3 h-px bg-foreground/50" style={{ width: `calc(${(Math.abs(metric === 'pnl' ? r.pnl : r.volume) / most) * 100}% - 12px)` }} />
              </td>
              <td className={cn(TD, 'text-right font-medium', r.pnl > 0 ? 'text-bid' : r.pnl < 0 ? 'text-ask' : '')}>{signed(r.pnl)}</td>
              <td className={cn(TD, 'hidden text-right sm:table-cell')}>{fmtCompact(r.volume, '$')}</td>
              <td className={cn(TD, 'hidden text-right text-muted-foreground md:table-cell')}>{r.trades.toLocaleString('en-US')}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  )
}
