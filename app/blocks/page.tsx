'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft, Pause, Play } from 'lucide-react'
import { ChainTape, TapeKey } from '@/components/explorer/ChainTape'
import { RowsLoading } from '@/components/explorer/common'
import { BlockTimeChart } from '@/components/explorer/consensus'
import { GoTo } from '@/components/explorer/GoTo'
import { useChainStats, useHeaders, useLiveBlocks } from '@/components/explorer/hooks'
import { BlocksTable } from '@/components/explorer/live-blocks'
import { Panel } from '@/components/explorer/ui'
import { PageHeader, Stats, WRAP } from '@/components/motion'
import { formatMs } from '@/lib/format'
import type { LiveBlock } from '@/lib/qrdx/live'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 25

export default function BlocksPage() {
  const stats = useChainStats(64)
  const { clock } = stats
  const [page, setPage] = useState(1)
  const [paused, setPaused] = useState(false)
  // Freeze the tip used for paging so pages don't shift while browsing history.
  const [anchor, setAnchor] = useState(-1)
  const live = useLiveBlocks(PAGE_SIZE + 1, { paused: paused || page !== 1 })

  const tip = stats.head
  const totalPages = tip >= 0 ? Math.ceil((tip + 1) / PAGE_SIZE) : 1
  const top = page === 1 ? -1 : anchor - (page - 1) * PAGE_SIZE
  // The page plus the block below it, so its oldest row has a parent to time against.
  const heights = useMemo(() => (top < 0 ? [] : Array.from({ length: PAGE_SIZE + 1 }, (_, i) => top - i).filter((h) => h >= 0)), [top])
  const history = useHeaders(heights, 1)
  const historyRows = useMemo<LiveBlock[]>(() => heights.map((h) => ({ height: h, hash: history.get(h)?.hash ?? null, observedAt: null, block: history.get(h) ?? null })), [heights, history])
  const rows = page === 1 ? live.blocks : historyRows

  const goTo = (next: number) => {
    if (page === 1 && next !== 1) setAnchor(tip)
    setPage(Math.min(Math.max(1, next), totalPages))
  }

  return (
    <div>
      <PageHeader
        eyebrow="Blocks"
        title={[{ text: 'Every block, as it' }, { text: 'lands', serif: true }]}
        text={clock ? `A slot opens every ${formatMs(clock.slotMs)}, and one validator fills it with the next block. Drag the tape to go back in time.` : 'Validators take turns making the next block. Drag the tape to go back in time.'}
      >
        <ChainTape className="mt-4 h-[120px]" />
        <TapeKey className="mt-2" />
      </PageHeader>

      <div className={cn(WRAP, 'space-y-6 py-8')}>
        <Stats
          items={[
            { label: 'Newest', value: tip >= 0 ? `#${tip.toLocaleString('en-US')}` : '…', sub: stats.currentEpoch != null ? `in epoch ${stats.currentEpoch.toLocaleString('en-US')}` : undefined },
            { label: 'A new block every', value: formatMs(stats.avg100Ms ?? stats.avgSinceGenesisMs), sub: stats.avg100Ms != null ? 'over the last 100 blocks' : 'since the first block' },
            { label: 'Slots used', value: stats.fillSinceGenesis != null ? `${(stats.fillSinceGenesis * 100).toFixed(2)}%` : '…', sub: stats.missedSinceGenesis != null ? `${stats.missedSinceGenesis.toLocaleString('en-US')} passed without a block, ever` : undefined },
            { label: 'Final after', value: stats.finalityLagEpochs != null && clock ? formatMs(stats.finalityLagEpochs * clock.slotMs * clock.slotsPerEpoch) : '…', sub: stats.finalizedEpoch != null ? `up to epoch ${stats.finalizedEpoch.toLocaleString('en-US')} can no longer change` : undefined },
          ]}
        />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Panel title="Time between blocks" right={stats.recentMissed ? `${stats.recentMissed} missed in the last ${stats.intervals.length}` : undefined} bodyClassName="p-4 sm:p-5">
            <BlockTimeChart stats={stats} count={60} height={206} />
          </Panel>
          <Panel title="Go to a block" bodyClassName="p-4 sm:p-5">
            <GoTo />
          </Panel>
        </div>

        <Panel
          title={page === 1 ? (paused ? 'Held still' : 'Latest blocks') : <span className="num">{`Blocks #${top.toLocaleString('en-US')} to #${Math.max(0, top - PAGE_SIZE + 1).toLocaleString('en-US')}`}</span>}
          right={
            page === 1 && (
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className={cn('press flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs', paused ? 'border-foreground bg-foreground text-background' : 'border-foreground/15 text-foreground hover:border-foreground/40')}
                title={paused ? 'Follow the chain again' : 'Hold the list still: four blocks arrive every second'}
              >
                {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                {paused ? `Resume${tip > live.head ? `, ${(tip - live.head).toLocaleString('en-US')} new` : ''}` : 'Pause'}
              </button>
            )
          }
        >
          {rows.length === 0 ? <RowsLoading rows={12} /> : <BlocksTable rows={rows} limit={PAGE_SIZE} live={page === 1 && !paused} />}
          <div className="flex items-center justify-between gap-2 border-t px-3 py-3 sm:px-4">
            <div className="flex gap-1.5">
              <PageButton onClick={() => goTo(1)} disabled={page === 1} label="Newest">
                <ChevronsLeft className="h-4 w-4" />
              </PageButton>
              <PageButton onClick={() => goTo(page - 1)} disabled={page === 1} label="Newer">
                <ChevronLeft className="h-4 w-4" /> <span className="hidden sm:inline">Newer</span>
              </PageButton>
            </div>
            <span className="num text-xs text-muted-foreground">
              Page {page.toLocaleString('en-US')} of {totalPages.toLocaleString('en-US')}
            </span>
            <PageButton onClick={() => goTo(page + 1)} disabled={page >= totalPages} label="Older">
              <span className="hidden sm:inline">Older</span> <ChevronRight className="h-4 w-4" />
            </PageButton>
          </div>
        </Panel>
      </div>
    </div>
  )
}

function PageButton({ children, onClick, disabled, label }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="press flex h-8 items-center gap-1 rounded-full border border-foreground/15 px-3 text-xs hover:border-foreground/40 disabled:pointer-events-none disabled:opacity-35">
      {children}
    </button>
  )
}
