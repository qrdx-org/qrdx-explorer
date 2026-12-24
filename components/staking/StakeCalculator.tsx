'use client'

import { useMemo, useState } from 'react'
import { useUsdPrices, usdOf } from '@/components/explorer/data'
import { Panel, fmtNum, fmtUsd } from '@/components/explorer/ui'
import { RollingNumber, Segment, Shimmer, Slider } from '@/components/motion'
import type { StakingParams, StakingPool } from '@/lib/qrdx/consensus'
import { formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'

const YEAR = 31_536_000
type Span = 'day' | 'month' | 'year' | 'five'
const SPANS: { value: Span; label: string; s: number; words: string }[] = [
  { value: 'day', label: 'A day', s: 86_400, words: 'after a day' },
  { value: 'month', label: 'A month', s: 2_592_000, words: 'after a month' },
  { value: 'year', label: 'A year', s: YEAR, words: 'after a year' },
  { value: 'five', label: '5 years', s: 5 * YEAR, words: 'after five years' },
]

/** What staking an amount would pay at the chain's rate, less what the validator keeps, rewards staked again each epoch. */
export function StakeCalculator({ params, pools, epoch }: { params: StakingParams | null; pools: StakingPool[]; epoch: number | null }) {
  const [text, setText] = useState('100')
  const [keeps, setKeeps] = useState<number | null>(null)
  const [span, setSpan] = useState<Span>('year')
  const prices = useUsdPrices(['QRDX'])
  const usd = Number(usdOf(prices, 'QRDX')?.price ?? 0)
  const base = pools.length ? Math.min(...pools.map((p) => p.commission_bps)) / 100 : (params?.default_commission_bps ?? 1000) / 100
  const cut = keeps ?? base
  const amount = Math.max(0, Number(text.replace(/,/g, '')) || 0)
  const rate = ((params?.reward_rate_bps_per_year ?? 0) / 10_000) * (1 - cut / 100)
  const s = SPANS.find((x) => x.value === span)!
  // Rewards join the stake every epoch, thousands of times a year: the same as growing without a pause.
  const after = (seconds: number) => amount * Math.exp(rate * (seconds / YEAR))
  const gain = after(s.s) - amount
  const curve = useMemo(() => {
    const top = Math.exp(rate * (s.s / YEAR)) - 1 || 1
    return Array.from({ length: 41 }, (_, i) => `${i ? 'L' : 'M'}${(i / 40) * 100} ${96 - ((Math.exp(rate * ((s.s / YEAR) * (i / 40))) - 1) / top) * 88}`).join('')
  }, [rate, s.s])
  if (!params) return <Shimmer className="h-96 w-full rounded-xl" />
  const few = amount > 0 && amount < Number(params.min_delegation)
  return (
    <Panel title="What staking pays" right={`${(params.reward_rate_bps_per_year / 100).toFixed(params.reward_rate_bps_per_year % 100 ? 2 : 0)}% a year, set by the chain`}>
      <div className="p-4 sm:p-5">
        <label className="field flex h-12 items-center gap-3 rounded-xl px-4">
          <span className="whitespace-nowrap text-[13px] text-muted-foreground">You stake</span>
          <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, ''))} aria-label="Amount to stake" className="num w-full bg-transparent text-right text-lg font-medium outline-none" />
          <span className="text-[13px] text-muted-foreground">QRDX</span>
        </label>
        <p className={cn('mt-2 h-4 text-xs', few ? 'text-warn' : 'text-muted-foreground')}>{few ? `The least you can stake is ${fmtNum(params.min_delegation, 4)} QRDX.` : usd && amount ? `Worth ${fmtUsd(amount * usd)} now` : ''}</p>
        <div className="mt-4 flex items-baseline justify-between text-[13px]">
          <span className="text-muted-foreground">The validator keeps</span>
          <span className="num font-medium">{cut.toFixed(cut % 1 ? 2 : 0)}% of the reward</span>
        </div>
        <Slider label="What the validator keeps" value={cut} min={0} max={100} step={1} onChange={setKeeps} format={(v) => `${v}%`} />
        <div className="mt-5">
          <Segment<Span> label="For how long" fill value={span} onChange={setSpan} options={SPANS} />
        </div>
      </div>
      <div className="border-t pt-5">
        <div className="px-4 sm:px-5">
          <div className="text-xs text-muted-foreground">You would have earned</div>
          <div className="mt-1.5 text-3xl font-medium tracking-[-0.03em]">
            <RollingNumber value={`+${fmtNum(gain, gain >= 100 ? 2 : gain >= 0.01 ? 4 : 8)}`} /> <span className="text-base tracking-normal text-muted-foreground">QRDX</span>
          </div>
          <div className="num mt-1.5 text-xs text-muted-foreground">
            {s.words}, {(rate * 100).toFixed(2)}% a year for you{usd && gain ? `, ${fmtUsd(gain * usd)} at today’s price` : ''}
          </div>
        </div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="mt-3 block h-20 w-full text-foreground">
          <path d={`${curve}L100 100L0 100Z`} className="fill-foreground/[0.07]" />
          <path key={span} d={curve} fill="none" stroke="currentColor" strokeWidth={1.6} vectorEffect="non-scaling-stroke" className="curve-in" />
        </svg>
      </div>
      <Journey params={params} epoch={epoch} />
      <p className="border-t px-4 py-3 text-xs leading-relaxed text-muted-foreground sm:px-5">Paid for every epoch the validator votes in, and staked again by itself. A share of trading fees comes on top and is not counted here. A validator that is punished loses half of what is staked with it.</p>
    </Panel>
  )
}

/** The way in and out: how long each step takes at this chain's pace. */
function Journey({ params, epoch }: { params: StakingParams; epoch: number | null }) {
  const span = (epochs: number) => (epoch ? formatDuration((epochs * epoch) / 1000) : `${epochs.toLocaleString('en-US')} epochs`)
  const steps = [
    { what: 'Starts to earn', when: span(params.warmup_epochs), of: 'after you stake' },
    { what: 'Earns', when: 'as long as you like', of: 'and grows by itself' },
    { what: 'Back with you', when: span(params.unbonding_epochs + params.withdrawal_delay_epochs), of: 'after you ask for it' },
  ]
  return (
    <ol className="grid grid-cols-3 border-t">
      {steps.map((x, i) => (
        <li key={x.what} className={cn('px-4 py-4 sm:px-5', i && 'border-l')}>
          <div className="text-xs text-muted-foreground">{x.what}</div>
          <div className="num mt-1 text-[13px] font-medium">{x.when}</div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">{x.of}</div>
        </li>
      ))}
    </ol>
  )
}
