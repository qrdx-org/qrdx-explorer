'use client'

import type { CSSProperties } from 'react'
import { Check } from 'lucide-react'
import { Shimmer } from '@/components/motion'
import { opLabel } from '@/lib/ops'
import type { ExplorerBlock } from '@/lib/qrdx'
import type { LiveBlock } from '@/lib/qrdx/live'
import { isOracleVote } from '@/lib/qrdx/indexed'
import { formatMs, timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useChain, useNow } from './ChainProvider'
import { AddressLink, BlockLink, formatPreciseTime } from './common'
import { slotTimeOf } from './consensus'
import { indexedCount, useRecentIndex } from './data'
import { blockWork } from './ChainTape'
import { TD, TH } from './ui'

/**
 * When a block happened, in node time: its slot's start (exact) once its header is read,
 * else when the stream announced it. Shown against the local clock, corrected for skew.
 */
export function useBlockTime(row: LiveBlock): number | null {
  const { clock, clockOffsetMs } = useChain()
  const nodeSeconds = slotTimeOf(clock, row.block) ?? row.observedAt ?? row.block?.timestamp ?? null
  return nodeSeconds == null ? null : nodeSeconds + clockOffsetMs / 1000
}

export function BlockAge({ row }: { row: LiveBlock }) {
  const at = useBlockTime(row)
  const now = useNow(250)
  return (
    <span className="num" title={at ? formatPreciseTime(at) : undefined}>
      {now ? timeAgo(at, now, true) : '—'}
    </span>
  )
}

/** Milliseconds from the parent block, from slots; null without both headers. */
export function intervalMs(block: ExplorerBlock | null, parent: ExplorerBlock | null | undefined, slotMs: number | undefined): { ms: number; missed: number } | null {
  if (!block || !parent || block.slot == null || parent.slot == null || !slotMs || block.height !== parent.height + 1) return null
  const slots = block.slot - parent.slot
  return { ms: slots * slotMs, missed: Math.max(0, slots - 1) }
}

export function Interval({ value }: { value: { ms: number; missed: number } | null }) {
  if (!value) return <span className="text-muted-foreground">…</span>
  return (
    <span className={cn('num', value.missed ? 'text-ask' : '')} title={value.missed ? `${value.missed} slot${value.missed === 1 ? '' : 's'} with no block before this one` : 'The next slot after its parent'}>
      {formatMs(value.ms)}
    </span>
  )
}

/** What is in a block: people's transactions, told apart from the validators' own price votes. */
export function useBlockContents(height: number, block: ExplorerBlock | null): { people: number; votes: number; ops: string[]; exact: boolean } | null {
  const index = useRecentIndex()
  const counted = indexedCount(index, height)
  if (counted != null) {
    const list = index!.perBlock.get(height) ?? []
    const people = list.filter((t) => !isOracleVote(t))
    return { people: people.length, votes: list.length - people.length, ops: [...new Set(people.map(opLabel))], exact: true }
  }
  return block ? { ...blockWork(block), ops: [], exact: false } : null
}

export function TxCount({ height, block }: { height: number; block: ExplorerBlock | null }) {
  const c = useBlockContents(height, block)
  if (!c) return <span className="text-muted-foreground">…</span>
  return <span className={cn('num', c.people ? 'text-foreground' : 'text-muted-foreground')}>{c.people}</span>
}

/** A block's transactions as dots, as on the tape: solid for people's, hollow for price votes. */
function Dots({ people, votes }: { people: number; votes: number }) {
  if (!people && !votes) return null
  return (
    <span aria-hidden className="dot-in inline-flex items-center gap-[3px]">
      {Array.from({ length: Math.min(8, people) }, (_, i) => (
        <span key={i} className="h-1.5 w-1.5 rounded-full bg-foreground" style={{ '--c': i } as CSSProperties} />
      ))}
      {Array.from({ length: Math.min(3, votes) }, (_, i) => (
        <span key={`v${i}`} className="h-1.5 w-1.5 rounded-full border border-foreground/40" />
      ))}
    </span>
  )
}

function BlockFinality({ row }: { row: LiveBlock }) {
  const { finalizedEpoch } = useChain()
  const b = row.block
  if (row.height === 0) return <span className="text-muted-foreground">First block</span>
  if (!b || finalizedEpoch == null || b.epoch == null) return <span className="text-muted-foreground">…</span>
  const final = b.epoch <= finalizedEpoch
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs', final ? 'text-foreground' : 'text-muted-foreground')} title={final ? 'Two thirds of the stake voted for this block’s epoch: it can no longer change' : 'Waiting for the votes that make its epoch final'}>
      {final ? <Check className="h-3 w-3 text-bid" strokeWidth={2.5} /> : <span className="h-1.5 w-1.5 rounded-full border border-current" />}
      {final ? 'Final' : 'Waiting'}
    </span>
  )
}

/** Compact rows for the home page: each new block slides in at the top. */
export function LatestBlocksList({ rows, limit = rows.length }: { rows: LiveBlock[]; limit?: number }) {
  const { clock } = useChain()
  return (
    <div>
      {rows.slice(0, limit).map((row, i) => (
        <ListRow key={row.height} row={row} parent={rows[i + 1]?.block} slotMs={clock?.slotMs} fresh={i === 0} />
      ))}
    </div>
  )
}

function ListRow({ row, parent, slotMs, fresh }: { row: LiveBlock; parent: ExplorerBlock | null | undefined; slotMs: number | undefined; fresh: boolean }) {
  const c = useBlockContents(row.height, row.block)
  const gap = intervalMs(row.block, parent, slotMs)
  return (
    <div data-row={`/block/${row.height}`} className={cn('flex h-[52px] items-center gap-4 border-b border-foreground/[0.07] px-4 text-[13px] transition-colors last:border-b-0 sm:px-5', fresh && 'flash-in')}>
      <span className="w-[5.5rem] shrink-0">
        <BlockLink height={row.height} className="block font-medium leading-tight" />
        <span className="text-xs text-muted-foreground">
          <BlockAge row={row} />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate leading-tight">{!c ? <span className="text-muted-foreground">Reading…</span> : c.ops.length ? c.ops.join(', ') : c.people ? `${c.people} transaction${c.people === 1 ? '' : 's'}` : <span className="text-muted-foreground">{c.votes ? 'Price votes' : 'Empty'}</span>}</span>
        {row.block?.proposer && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            by <AddressLink address={row.block.proposer} className="text-xs text-muted-foreground" />
          </span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {c && <Dots people={c.people} votes={c.votes} />}
        {gap?.missed ? <span className="text-[11px] text-ask">{gap.missed} missed</span> : null}
      </span>
    </div>
  )
}

/**
 * The full table for /blocks. `rows` newest first; the row after each is its parent when
 * consecutive. Shows the first `limit` rows (pass one row more, so the last shown has a parent).
 */
export function BlocksTable({ rows, live, limit = rows.length }: { rows: LiveBlock[]; live: boolean; limit?: number }) {
  const { clock } = useChain()
  return (
    <div className="overflow-x-auto">
      <table className="num w-full text-[13px]">
        <thead>
          <tr className="border-b text-left">
            <th className={TH}>Block</th>
            <th className={TH}>Made</th>
            <th className={TH}>What is in it</th>
            <th className={cn(TH, 'hidden md:table-cell')}>Made by</th>
            <th className={cn(TH, 'hidden text-right lg:table-cell')}>Slot</th>
            <th className={cn(TH, 'hidden text-right sm:table-cell')}>Took</th>
            <th className={cn(TH, 'hidden text-right sm:table-cell')}>State</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, limit).map((row, i) => (
            <TableRow key={row.height} row={row} parent={rows[i + 1]?.block} fresh={live && i === 0} slotMs={clock?.slotMs} perEpoch={clock?.slotsPerEpoch} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TableRow({ row, parent, fresh, slotMs, perEpoch }: { row: LiveBlock; parent: ExplorerBlock | null | undefined; fresh: boolean; slotMs: number | undefined; perEpoch: number | undefined }) {
  const b = row.block
  const c = useBlockContents(row.height, b)
  return (
    <tr data-row={`/block/${row.height}`} className={cn('h-[46px] border-b border-foreground/[0.07] transition-colors last:border-b-0', fresh && 'flash-in')}>
      <td className={cn(TD, 'py-1.5')}>
        <BlockLink height={row.height} className="font-medium" />
      </td>
      <td className={cn(TD, 'whitespace-nowrap py-1.5 text-muted-foreground')}>
        <BlockAge row={row} />
      </td>
      <td className={cn(TD, 'w-full max-w-0 py-1.5')}>
        <span className="flex items-center gap-2.5">
          {c && <Dots people={c.people} votes={c.votes} />}
          <span className="truncate">
            {!c ? (
              <span className="text-muted-foreground">Reading…</span>
            ) : c.ops.length ? (
              c.ops.join(', ')
            ) : c.people ? (
              `${c.people} transaction${c.people === 1 ? '' : 's'}`
            ) : (
              <span className="text-muted-foreground">{c.votes ? 'Price votes' : 'Empty'}</span>
            )}
          </span>
        </span>
      </td>
      <td className={cn(TD, 'hidden whitespace-nowrap py-1.5 md:table-cell')}>{b ? b.proposer ? <AddressLink address={b.proposer} avatar /> : <span className="text-muted-foreground">Genesis</span> : <Shimmer className="h-3 w-28" />}</td>
      <td className={cn(TD, 'hidden whitespace-nowrap py-1.5 text-right text-muted-foreground lg:table-cell')}>
        {b?.slot != null ? (
          <span title={perEpoch ? `Slot ${(b.slot % perEpoch) + 1} of ${perEpoch} in epoch ${b.epoch?.toLocaleString('en-US')}` : undefined}>{b.slot.toLocaleString('en-US')}</span>
        ) : (
          '…'
        )}
      </td>
      <td className={cn(TD, 'hidden whitespace-nowrap py-1.5 text-right sm:table-cell')}>
        <Interval value={intervalMs(b, parent, slotMs)} />
      </td>
      <td className={cn(TD, 'hidden py-1.5 text-right sm:table-cell')}>
        <BlockFinality row={row} />
      </td>
    </tr>
  )
}
