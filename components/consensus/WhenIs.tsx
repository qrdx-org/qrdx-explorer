'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useNodeNow } from '@/components/explorer/ChainProvider'
import { INK } from '@/components/explorer/common'
import type { ChainStats } from '@/components/explorer/hooks'
import { Panel } from '@/components/explorer/ui'
import { RollingNumber, Segment } from '@/components/motion'
import { epochMs, epochOf, slotAt, slotStartMs } from '@/lib/qrdx/consensus'
import { formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'

type By = 'block' | 'epoch' | 'time'
const local = (ms: number) => {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

/**
 * Block, epoch and time, each worked out from the others: slots start on a fixed clock, and a height
 * still to come is placed by how full the last thousand blocks' slots were.
 */
export function WhenIs({ stats }: { stats: ChainStats }) {
  const { clock, head } = stats
  const [by, setBy] = useState<By>('block')
  const [text, setText] = useState('')
  const now = useNodeNow(1000)
  const perBlock = stats.avg1000Ms ?? stats.avg100Ms ?? clock?.slotMs ?? 250
  const headMs = clock && stats.headBlock?.slot != null ? slotStartMs(clock, stats.headBlock.slot) : now

  const example = by === 'block' ? String(Math.ceil((head + 1) / 100_000) * 100_000) : by === 'epoch' ? String(Math.ceil(((stats.currentEpoch ?? 0) + 1) / 1000) * 1000) : local(now + 86_400_000)
  const value = text || (head >= 0 && clock ? example : '')
  const n = Number(value.replace(/[,\s#]/g, ''))
  const at = !clock || !value ? null : by === 'block' ? (n >= 0 && n <= 1e12 ? headMs + (n - head) * perBlock : null) : by === 'epoch' ? (n >= 0 && n <= 1e10 ? clock.genesisMs + n * epochMs(clock) : null) : new Date(value).getTime() || null
  const past = at != null && at <= now
  const slot = at != null && clock && at >= clock.genesisMs ? slotAt(clock, at) : null
  const height = by === 'block' ? n : at != null ? Math.round(head + (at - headMs) / perBlock) : null
  const known = height != null && height >= 0 && height <= head
  // A past height is only near its time by this reckoning; the block itself has the exact one.
  const about = by === 'block' ? 'about ' : ''
  return (
    <Panel title="When is it" right="Block, epoch or time">
      <div className="p-4 sm:p-5">
        <Segment<By>
          label="Look up by"
          fill
          value={by}
          onChange={(v) => {
            setBy(v)
            setText('')
          }}
          options={[
            { value: 'block', label: 'A block' },
            { value: 'epoch', label: 'An epoch' },
            { value: 'time', label: 'A time' },
          ]}
        />
        <label className="field mt-4 flex h-12 items-center rounded-xl px-4">
          <input
            type={by === 'time' ? 'datetime-local' : 'text'}
            inputMode={by === 'time' ? undefined : 'numeric'}
            value={by === 'time' ? value : text}
            placeholder={by === 'time' ? undefined : example}
            onChange={(e) => setText(by === 'time' ? e.target.value : e.target.value.replace(/[^\d,]/g, ''))}
            aria-label={by === 'block' ? 'Block height' : by === 'epoch' ? 'Epoch' : 'Time'}
            className="num w-full bg-transparent text-lg font-medium outline-none placeholder:text-muted-foreground/70 dark:[color-scheme:dark]"
          />
        </label>
      </div>
      <div className="border-t p-4 sm:p-5" aria-live="polite">
        {at == null ? (
          <p className="text-[13px] text-muted-foreground">{clock ? 'That is not one.' : 'Reading the chain’s clock…'}</p>
        ) : (
          <>
            <div className="text-xs text-muted-foreground">{past ? 'That was' : 'That is in'}</div>
            <div className="mt-1.5 text-2xl font-medium tracking-[-0.03em]">
              <RollingNumber value={past ? `${about}${formatDuration((now - at) / 1000)} ago` : `${about}${formatDuration((at - now) / 1000)}`} />
            </div>
            <dl className="num mt-4 grid grid-cols-[1.45fr_1fr_1fr] gap-3 border-t pt-4 text-[13px]">
              <div className={cn(by === 'time' && 'opacity-60')}>
                <dt className="text-xs text-muted-foreground">Time</dt>
                <dd className="mt-1 font-medium">{new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', year: Math.abs(at - now) > 15_552_000_000 ? 'numeric' : undefined })}</dd>
              </div>
              <div className={cn(by === 'epoch' && 'opacity-60')}>
                <dt className="text-xs text-muted-foreground">Epoch</dt>
                <dd className="mt-1 font-medium">{slot != null && clock ? epochOf(clock, slot).toLocaleString('en-US') : 'before the start'}</dd>
              </div>
              <div className={cn(by === 'block' && !known && 'opacity-60')}>
                <dt className="text-xs text-muted-foreground">Block{by === 'block' ? '' : ', about'}</dt>
                <dd className="mt-1 font-medium">
                  {height == null || height < 0 ? (
                    '–'
                  ) : known ? (
                    <Link href={`/block/${height}`} className={INK}>
                      #{height.toLocaleString('en-US')}
                    </Link>
                  ) : (
                    `#${height.toLocaleString('en-US')}`
                  )}
                </dd>
              </div>
            </dl>
          </>
        )}
      </div>
    </Panel>
  )
}
