'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'

export interface JourneyStep {
  id: string
  title: string
  blocks: number
  when: string
  text: string
}

/** What a proposal goes through, each stage as wide as it is long. Point at one to read what happens in it. */
export function Journey({ steps }: { steps: JourneyStep[] }) {
  const [at, setAt] = useState(steps[0]?.id)
  const total = steps.reduce((s, x) => s + x.blocks, 0) || 1
  const step = steps.find((s) => s.id === at) ?? steps[0]
  if (!step) return null
  let before = 0
  return (
    <div>
      <div className="flex gap-[3px]" role="tablist" aria-label="Stages of a proposal">
        {steps.map((s, i) => {
          const on = s === step
          return (
            <button key={s.id} type="button" role="tab" aria-selected={on} onClick={() => setAt(s.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && setAt(s.id)} className="group min-w-[84px] text-left" style={{ width: `${(s.blocks / total) * 100}%` }}>
              <span className={cn('block h-12 rounded-lg border transition-colors duration-300', on ? 'border-foreground bg-foreground' : i === steps.length - 1 ? 'border-dashed border-foreground/25 group-hover:border-foreground/50' : 'border-foreground/15 bg-foreground/[0.07] group-hover:bg-foreground/[0.14]')} />
              <span className={cn('mt-2.5 block truncate text-[13px] font-medium transition-colors', on ? '' : 'text-muted-foreground')}>{s.title}</span>
              <span className="num block text-xs text-muted-foreground">{s.when}</span>
            </button>
          )
        })}
      </div>
      <p key={step.id} className="swap-in mt-5 min-h-[3.25rem] max-w-3xl border-t pt-4 text-[13px] leading-relaxed text-muted-foreground">
        {step.text}{' '}
        <span className="num text-foreground">
          {steps.map((s) => {
            const from = before
            before += s.blocks
            return s === step ? `Blocks ${(from + 1).toLocaleString('en-US')} to ${before.toLocaleString('en-US')} after it is made.` : ''
          })}
        </span>
      </p>
    </div>
  )
}
