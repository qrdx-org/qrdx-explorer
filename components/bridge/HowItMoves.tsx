'use client'

import { useState } from 'react'
import { ArrowRight, Flame, Lock, ShieldCheck, Sparkles, Undo2, Users } from 'lucide-react'
import { Panel } from '@/components/explorer/ui'
import { Segment } from '@/components/motion'
import { cn } from '@/lib/utils'

type Way = 'in' | 'out'

/** The steps of a deposit and of a withdrawal, in the order they happen. */
export function HowItMoves({ from, window: days }: { from: string; window: string | null }) {
  const [way, setWay] = useState<Way>('in')
  const [at, setAt] = useState(0)
  const steps = {
    in: [
      { icon: Lock, where: from, title: 'Locked there', text: `You send a coin to the bridge’s lockbox on ${from === 'Another chain' ? 'the other chain' : from}, with your QRDX address. It stays there for as long as it is used here.` },
      { icon: Users, where: 'The validators', title: 'Seen by two thirds', text: 'Each validator reads the lockbox itself, and only from blocks that can no longer change there. When more than two thirds of the stake saw the same deposit, it counts. Anyone can also prove one, without waiting for them.' },
      { icon: Sparkles, where: 'QRDX', title: 'Made here', text: `The chain makes the same amount for you, once and only once. No key can make any.${days ? ` A deposit older than ${days} is given back over there instead.` : ''}` },
    ],
    out: [
      { icon: Flame, where: 'QRDX', title: 'Burned here', text: 'You ask to withdraw, and the chain destroys the amount and writes down who it is for.' },
      { icon: ShieldCheck, where: 'QRDX', title: 'Final', text: 'The block with your withdrawal becomes final, which takes seconds. It can no longer be undone.' },
      { icon: Undo2, where: from, title: 'Paid out there', text: 'Whoever keeps the lockbox pays the coin out to the address you gave. This last step happens on the other chain, so this site can not see it.' },
    ],
  }[way]
  const step = steps[at]
  return (
    <Panel
      title="How it moves"
      right={
        <Segment<Way>
          label="Which way"
          size="xs"
          quiet
          value={way}
          onChange={(w) => {
            setWay(w)
            setAt(0)
          }}
          options={[
            { value: 'in', label: 'To QRDX' },
            { value: 'out', label: 'From QRDX' },
          ]}
        />
      }
      bodyClassName="p-4 sm:p-6"
    >
      <div key={way} className="rise-in flex items-stretch">
        {steps.map((s, i) => {
          const Icon = s.icon
          const on = i === at
          return (
            <div key={s.title} className={cn('flex items-center', i && 'min-w-0 flex-[1.35]', !i && 'flex-1')}>
              {i > 0 && (
                <span aria-hidden className="relative mx-1.5 h-4 min-w-[14px] flex-[0.35] sm:mx-3">
                  <svg viewBox="0 0 100 16" preserveAspectRatio="none" className={cn('h-full w-full', i <= at || at === 0 ? 'text-foreground' : 'text-foreground/40')}>
                    <line x1="0" y1="8" x2="100" y2="8" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" className="flow-line" />
                  </svg>
                </span>
              )}
              <button type="button" aria-pressed={on} onClick={() => setAt(i)} onPointerEnter={(e) => e.pointerType === 'mouse' && setAt(i)} className={cn('press flex min-h-[116px] min-w-0 flex-1 flex-col justify-between rounded-xl border p-3 text-left transition-colors sm:p-4', on ? 'border-foreground/60 bg-foreground/[0.05]' : 'border-foreground/12 hover:border-foreground/35')}>
                <Icon className="h-5 w-5" strokeWidth={1.6} />
                <span className="mt-4 block">
                  <span className="block text-[11px] leading-tight text-muted-foreground">{s.where}</span>
                  <span className="mt-0.5 block text-[13px] font-medium leading-tight tracking-tight sm:text-[15px]">{s.title}</span>
                </span>
              </button>
            </div>
          )
        })}
      </div>
      <div className="mt-5 flex items-start gap-4 border-t pt-4">
        <p key={`${way}${at}`} className="swap-in min-h-[4rem] flex-1 text-[13px] leading-relaxed text-muted-foreground">
          {step.text}
        </p>
        <button type="button" onClick={() => setAt((i) => (i + 1) % steps.length)} className="press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-foreground/15 px-3 text-xs hover:border-foreground/40">
          {at === steps.length - 1 ? 'Again' : 'Then'} <ArrowRight className="h-3 w-3" />
        </button>
      </div>
    </Panel>
  )
}
