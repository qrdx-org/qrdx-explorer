'use client'

import { useCallback, useState } from 'react'
import { ActivityChart, MostActive, OpsBreakdown, useActivity, useActivityFigures, type ActivityWindow } from '@/components/explorer/activity'
import { HistoryTable } from '@/components/explorer/HistoryTable'
import { Panel } from '@/components/explorer/ui'
import { PageHeader, Stats, WRAP } from '@/components/motion'
import { FAMILIES } from '@/lib/ops'
import { getLatestTransactions } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'

/** What people are doing on the chain: as it happens, over the last while, and by kind. */
export default function TransactionsPage() {
  const load = useCallback((q: { limit: number; cursor: string | null; kinds: string | null }) => getLatestTransactions(q), [])
  const { txs } = useActivity()
  const f = useActivityFigures()
  const [op, setOp] = useState<string | null>(null)
  const [window, setWindow] = useState<ActivityWindow | null>(null)

  // A stretch of the chart opens the list at its newest transaction; the index is entered by block.
  const newest = window && txs.find((t) => t.timestamp < window.to)
  const start = window && newest ? { cursor: `${newest.block_height + 1}:0`, label: new Date(window.to * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), clear: () => setWindow(null) } : null

  return (
    <div>
      <PageHeader eyebrow="Transactions" title={[{ text: 'What people are' }, { text: 'doing', serif: true }]} text="Every payment, trade and contract call, told in a sentence and added the moment it lands.">
        <Stats
          items={[
            { label: 'Transactions', value: f.ready ? f.people.toLocaleString('en-US') : '…', sub: f.ready ? `in the last ${f.reach}` : 'reading' },
            { label: 'Accounts active', value: f.ready ? f.senders.toLocaleString('en-US') : '…', sub: 'sent at least one of them' },
            { label: 'Went through', value: f.ready ? (f.people ? `${(((f.people - f.failed) / f.people) * 100).toFixed(1)}%` : '–') : '…', sub: f.failed ? `${f.failed.toLocaleString('en-US')} failed, their fee was still paid` : 'none failed' },
            { label: 'Mostly', value: f.busiest ? <span className="font-sans">{FAMILIES[f.busiest[0]]}</span> : '…', sub: f.busiest ? `${Math.round((f.busiest[1] / f.people) * 100)}% of them` : undefined },
          ]}
        />
      </PageHeader>
      <div className={cn(WRAP, 'space-y-6 py-8')}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Panel title="Over time" right="Click a bar to open the list there" bodyClassName="p-4 sm:p-5">
            <ActivityChart height={190} count={60} onPick={(w) => setWindow((p) => (p?.from === w.from ? null : w))} picked={window} />
          </Panel>
          <Panel title="By kind" right="Click to filter" bodyClassName="p-4 sm:p-5">
            <OpsBreakdown limit={6} picked={op} onPick={(o) => setOp((p) => (p === o ? null : o))} />
            <div className="mt-4 border-t pt-4">
              <MostActive limit={3} />
            </div>
          </Panel>
        </div>
        <Panel>
          <HistoryTable load={load} live pick={op ? { op, clear: () => setOp(null) } : null} start={start} />
        </Panel>
      </div>
    </div>
  )
}
