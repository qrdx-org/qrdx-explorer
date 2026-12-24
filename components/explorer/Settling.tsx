'use client'

import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import type { ExplorerBlock } from '@/lib/qrdx'
import { epochMs, slotStartMs } from '@/lib/qrdx/consensus'
import { formatMs } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useChain, useNodeNow } from './ChainProvider'
import { formatPreciseTime } from './common'
import { slotTimeOf, useFinalityOf } from './consensus'
import { useChainStats } from './hooks'

export interface Settling {
  state: 'genesis' | 'finalized' | 'pending' | 'unknown'
  /** When it was made (unix seconds, local clock). */
  madeAt: number | null
  /** When its epoch closes, and when the epoch should be final at the pace finality runs now (local ms). */
  closesAt: number | null
  finalAt: number | null
  now: number
}

/** How far a block has come: made, its epoch closed, final. */
export function useSettling(block: ExplorerBlock | null): Settling {
  const { clock, clockOffsetMs } = useChain()
  const stats = useChainStats(0)
  const state = useFinalityOf(block)
  const now = useNodeNow(250)
  const made = slotTimeOf(clock, block)
  if (!clock || block?.epoch == null || made == null) return { state, madeAt: null, closesAt: null, finalAt: null, now: now + clockOffsetMs }
  const at = (epoch: number) => slotStartMs(clock, epoch * clock.slotsPerEpoch) + clockOffsetMs
  return {
    state,
    madeAt: made + clockOffsetMs / 1000,
    closesAt: at(block.epoch + 1),
    finalAt: stats.finalityLagEpochs != null ? at(block.epoch + stats.finalityLagEpochs + 1) : null,
    now: now + clockOffsetMs,
  }
}

/** The three steps from made to settled, the line between them filling as time passes. */
export function SettlingTrack({ block, first, className }: { block: ExplorerBlock | null; first: { title: ReactNode; text?: ReactNode }; className?: string }) {
  const { clock } = useChain()
  const s = useSettling(block)
  const done = s.state === 'finalized' || s.state === 'genesis'
  const closed = done || (s.closesAt != null && s.now >= s.closesAt)
  const part = (from: number | null, to: number | null) => (from == null || to == null || to <= from ? 0 : Math.min(1, Math.max(0, (s.now - from) / (to - from))))
  const toClose = closed ? 1 : part(s.madeAt == null ? null : s.madeAt * 1000, s.closesAt)
  // The vote can land a little late: hold just short of done until it is in.
  const toFinal = done ? 1 : Math.min(0.94, part(s.closesAt, s.finalAt))
  const left = s.finalAt == null ? null : s.finalAt - s.now
  return (
    <ol className={cn('grid gap-y-0 sm:grid-cols-3', className)}>
      <Step on fill={toClose} title={first.title}>
        {first.text ?? (s.madeAt ? formatPreciseTime(s.madeAt) : null)}
      </Step>
      <Step on={closed} fill={toFinal} title={closed ? 'Its epoch is complete' : 'Its epoch fills up'}>
        {s.state === 'genesis' ? 'The first block starts the chain.' : closed ? `All ${clock?.slotsPerEpoch ?? 32} slots of epoch ${block?.epoch?.toLocaleString('en-US') ?? ''} have passed.` : s.closesAt ? `${formatMs(s.closesAt - s.now)} until its ${clock?.slotsPerEpoch} turns have passed.` : null}
      </Step>
      <Step on={done} last title={done ? 'Final' : 'Final soon'}>
        {done ? 'Two thirds of the stake agreed. It can no longer change.' : left != null && left > 0 ? `In about ${formatMs(left)}, once two thirds of the stake agree.` : clock ? `Any moment now: the votes for an epoch take about ${formatMs(epochMs(clock))}.` : null}
      </Step>
    </ol>
  )
}

function Step({ on, fill = 0, last, title, children }: { on: boolean; fill?: number; last?: boolean; title: ReactNode; children: ReactNode }) {
  return (
    <li className={cn('relative pb-6 pl-8 last:pb-0 sm:pb-0 sm:pl-0 sm:pr-6 sm:pt-8')}>
      {!last && (
        <>
          <span aria-hidden className="absolute left-[8.5px] top-[18px] h-[calc(100%-18px)] w-px bg-foreground/15 sm:left-[18px] sm:top-[8.5px] sm:h-px sm:w-[calc(100%-18px)]" />
          <span aria-hidden className="absolute left-[8.5px] top-[18px] w-px bg-foreground transition-[height] duration-300 ease-linear sm:hidden" style={{ height: `calc((100% - 18px) * ${fill})` }} />
          <span aria-hidden className="absolute left-[18px] top-[8.5px] hidden h-px bg-foreground transition-[width] duration-300 ease-linear sm:block" style={{ width: `calc((100% - 18px) * ${fill})` }} />
        </>
      )}
      <span className={cn('absolute left-0 top-0 flex h-[18px] w-[18px] items-center justify-center rounded-full border transition-colors duration-500', on ? 'border-foreground bg-foreground text-background' : 'border-foreground/30 bg-card')}>
        {on ? <Check className="pop h-2.5 w-2.5" strokeWidth={3.5} /> : <span className="pulse-dot h-1 w-1 rounded-full bg-foreground/60 text-foreground/60" />}
      </span>
      <p className={cn('text-[13.5px] font-medium leading-tight tracking-tight transition-colors duration-500', !on && 'text-muted-foreground')}>{title}</p>
      {children && <p className="num mt-1 text-xs leading-relaxed text-muted-foreground">{children}</p>}
    </li>
  )
}
