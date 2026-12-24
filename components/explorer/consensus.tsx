'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bars, type Bar } from '@/components/charts/Bars'
import { Shimmer } from '@/components/motion'
import type { ExplorerBlock } from '@/lib/qrdx'
import { epochMs, slotStartMs, type SlotClock } from '@/lib/qrdx/consensus'
import { formatMs } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useChain, useNodeNow } from './ChainProvider'
import { useLiveBlocks, type ChainStats } from './hooks'

type SlotState = 'block' | 'missed' | 'current' | 'future' | 'pending'

const SLOT_STYLE: Record<SlotState, string> = {
  block: 'bg-foreground/75 group-hover/slot:bg-foreground',
  missed: 'bg-ask/60 group-hover/slot:bg-ask',
  current: 'bg-foreground/25 ring-1 ring-inset ring-foreground/70',
  future: 'bg-foreground/[0.05]',
  pending: 'bg-foreground/[0.14]',
}

const SLOT_WORDS: Record<Exclude<SlotState, 'block'>, string> = { missed: 'passed without a block', current: 'happening now', future: 'still to come', pending: 'not read yet' }

/**
 * Every slot of the last epochs: a block, a missed slot, or not read yet. Point at one to see when it
 * was; a block opens.
 * A slot counts as missed only between two consecutive blocks whose headers are both
 * read (block h at slot a, block h+1 at slot b: slots a+1 … b−1 had no block).
 */
export function SlotMap({ stats, epochs = 2, className }: { stats: ChainStats; epochs?: number; className?: string }) {
  const { clock, currentSlot, currentEpoch } = stats
  const span = clock ? clock.slotsPerEpoch * epochs + 8 : 72
  const { blocks } = useLiveBlocks(span)
  const [hover, setHover] = useState<number | null>(null)

  const rows = useMemo(() => {
    if (!clock || currentSlot == null || currentEpoch == null) return []
    const headers = blocks.map((b) => b.block).filter((b): b is ExplorerBlock => !!b && b.slot != null)
    const bySlot = new Map(headers.map((b) => [b.slot!, b]))
    const byHeight = new Map(headers.map((b) => [b.height, b]))
    const missed = new Set<number>()
    for (const b of headers) {
      const next = byHeight.get(b.height + 1)
      if (next?.slot != null) for (let s = b.slot! + 1; s < next.slot; s++) missed.add(s)
    }
    const out: { epoch: number; cells: { slot: number; state: SlotState; block: ExplorerBlock | null }[] }[] = []
    for (let e = currentEpoch - epochs + 1; e <= currentEpoch; e++) {
      if (e < 0) continue
      const cells = Array.from({ length: clock.slotsPerEpoch }, (_, i) => {
        const slot = e * clock.slotsPerEpoch + i
        const block = bySlot.get(slot) ?? null
        const state: SlotState = block ? 'block' : slot > currentSlot ? 'future' : slot === currentSlot ? 'current' : missed.has(slot) ? 'missed' : 'pending'
        return { slot, state, block }
      })
      out.push({ epoch: e, cells })
    }
    return out
  }, [blocks, clock, currentSlot, currentEpoch, epochs])

  if (!clock) return <Shimmer className={cn('h-28 w-full', className)} />
  const at = hover == null ? null : rows.flatMap((r) => r.cells).find((c) => c.slot === hover)

  return (
    <div className={cn('space-y-3.5', className)} onPointerLeave={() => setHover(null)}>
      <p className="num h-4 truncate text-xs text-muted-foreground">
        {at ? (
          <>
            <span className="text-foreground">{at.block ? `Block #${at.block.height.toLocaleString('en-US')}` : `Slot ${at.slot.toLocaleString('en-US')}`}</span>{' '}
            {at.state === 'block' ? `in slot ${at.slot.toLocaleString('en-US')}` : SLOT_WORDS[at.state]} · {new Date(slotStartMs(clock, at.slot)).toLocaleTimeString([], { hour12: false })}
          </>
        ) : (
          `Each square is ${formatMs(clock.slotMs)}: one slot, for one validator to fill`
        )}
      </p>
      {rows.map((row) => {
        const produced = row.cells.filter((c) => c.state === 'block').length
        const missedCount = row.cells.filter((c) => c.state === 'missed').length
        const final = stats.finalizedEpoch != null && row.epoch <= stats.finalizedEpoch
        return (
          <div key={row.epoch}>
            <div className="num mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
              <span>
                Epoch <span className="text-foreground">{row.epoch.toLocaleString('en-US')}</span>
                {row.epoch === currentEpoch ? ' · now' : final ? ' · final' : ' · waiting to be final'}
              </span>
              <span>
                {produced} block{produced === 1 ? '' : 's'}
                {missedCount ? <span className="text-ask"> · {missedCount} missed</span> : ''}
              </span>
            </div>
            <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${clock.slotsPerEpoch}, minmax(0, 1fr))` }}>
              {row.cells.map((c) => {
                const cell = <span className={cn('block h-6 rounded-[3px] transition-colors duration-300 sm:h-7', SLOT_STYLE[c.state])} />
                return c.block ? (
                  <Link key={c.slot} href={`/block/${c.block.height}`} aria-label={`Block ${c.block.height}`} onPointerEnter={() => setHover(c.slot)} onFocus={() => setHover(c.slot)} className="group/slot">
                    {cell}
                  </Link>
                ) : (
                  <span key={c.slot} onPointerEnter={() => setHover(c.slot)} className="group/slot">
                    {cell}
                  </span>
                )
              })}
            </div>
          </div>
        )
      })}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-muted-foreground">
        <Legend className="bg-foreground/75">Block</Legend>
        <Legend className="bg-ask/60">Missed</Legend>
        <Legend className="bg-foreground/25 ring-1 ring-inset ring-foreground/70">Now</Legend>
        <Legend className="bg-foreground/[0.14]">Not read yet</Legend>
      </div>
    </div>
  )
}

function Legend({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn('h-2.5 w-2.5 rounded-[2px]', className)} />
      {children}
    </span>
  )
}

/** Where the node's clock is in the current epoch, and how long until the next. */
export function EpochProgress({ clock, className }: { clock: SlotClock; className?: string }) {
  const now = useNodeNow(Math.min(clock.slotMs, 250))
  const length = epochMs(clock)
  const into = (((now - clock.genesisMs) % length) + length) % length
  const slot = Math.floor(into / clock.slotMs)
  return (
    <div className={className}>
      <div className="h-[3px] overflow-hidden rounded-full bg-foreground/10">
        <div className="h-full rounded-full bg-foreground transition-[width] duration-200 ease-linear" style={{ width: `${(into / length) * 100}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
        <span className="num">
          Slot {slot + 1} of {clock.slotsPerEpoch}
        </span>
        <span className="num">Next epoch in {formatMs(length - into)}</span>
      </div>
    </div>
  )
}

/** Block times from slots (exact to the slot), one bar per block; missed slots stand out. */
export function BlockTimeChart({ stats, count = 48, height = 130 }: { stats: ChainStats; count?: number; height?: number }) {
  const router = useRouter()
  const bars = useMemo<Bar[]>(
    () =>
      stats.intervals.slice(-count).map((i) => ({
        key: i.height,
        values: [{ value: i.ms, className: i.slots > 1 ? 'bg-ask' : 'bg-foreground/70', label: 'ms' }],
        tooltip: `Block #${i.height.toLocaleString('en-US')} · ${formatMs(i.ms)} after the one before${i.slots > 1 ? ` · ${i.slots - 1} slot${i.slots > 2 ? 's' : ''} missed` : ''}`,
      })),
    [stats.intervals, count],
  )
  if (!stats.clock || bars.length < 2) return <Shimmer className="w-full" style={{ height: height + 24 }} />
  return <Bars bars={bars} height={height} max={stats.clock.slotMs * 2} caption={`The last ${bars.length} blocks. A bar of ${formatMs(stats.clock.slotMs)} is a block made on time; red ones waited for a missed slot`} onPick={(h) => router.push(`/block/${h}`)} />
}

/** The last epochs on their way to final: finished ones solid, waiting ones outlined, the current one filling. */
export function FinalityStrip({ stats, shown = 8 }: { stats: ChainStats; shown?: number }) {
  const { clock, currentEpoch, finalizedEpoch, finalityLagEpochs, slotInEpoch } = stats
  if (!clock || currentEpoch == null || finalizedEpoch == null) return <Shimmer className="h-16 w-full" />
  const first = Math.max(0, currentEpoch - shown + 1)
  return (
    <div>
      <div className="flex gap-1">
        {Array.from({ length: currentEpoch - first + 1 }, (_, i) => first + i).map((e) => {
          // A phone has room to name eight of them.
          const state = e <= finalizedEpoch ? 'final' : e === currentEpoch ? 'now' : 'waiting'
          return (
            <span key={e} title={`Epoch ${e.toLocaleString('en-US')}: ${state === 'final' ? 'final, it can no longer change' : state === 'now' ? 'being made now' : 'waiting for enough votes'}`} className={cn('min-w-0 flex-1', e <= currentEpoch - 8 && 'hidden sm:block')}>
              <span className={cn('relative block h-9 overflow-hidden rounded-md border transition-colors duration-700', state === 'final' ? 'border-foreground bg-foreground' : state === 'waiting' ? 'border-dashed border-foreground/35' : 'border-foreground/25')}>
                {state === 'now' && <span className="absolute inset-y-0 left-0 bg-foreground/20 transition-[width] duration-300 ease-linear" style={{ width: `${(((slotInEpoch ?? 0) + 1) / clock.slotsPerEpoch) * 100}%` }} />}
              </span>
              <span className={cn('num mt-1.5 block truncate text-center text-[10.5px]', state === 'final' ? 'text-foreground' : 'text-muted-foreground')}>{e.toLocaleString('en-US')}</span>
            </span>
          )
        })}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Solid epochs are final: two thirds of the stake voted for them and they can no longer change.
        {finalityLagEpochs != null && (
          <>
            {' '}
            A block gets there about <span className="num text-foreground">{formatMs(finalityLagEpochs * epochMs(clock))}</span> after it is made.
          </>
        )}
      </p>
    </div>
  )
}

/** The block's place in time: when its slot started, from the slot clock. */
export function slotTimeOf(clock: SlotClock | null, block: Pick<ExplorerBlock, 'slot'> | null): number | null {
  return clock && block?.slot != null ? slotStartMs(clock, block.slot) / 1000 : null
}

/** The chain's head epoch and finality in one line, for headers. */
export function useFinalityOf(block: Pick<ExplorerBlock, 'epoch' | 'height'> | null): 'genesis' | 'finalized' | 'pending' | 'unknown' {
  const { finalizedEpoch } = useChain()
  if (!block) return 'unknown'
  if (block.height === 0) return 'genesis'
  if (finalizedEpoch == null || block.epoch == null) return 'unknown'
  return block.epoch <= finalizedEpoch ? 'finalized' : 'pending'
}
