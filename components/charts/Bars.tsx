'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface Bar {
  key: string | number
  /** Stacked segments, bottom first; `className` is the segment's background. */
  values: { value: number; className: string; label: string }[]
  /** What the bar says when pointed at. */
  tooltip: ReactNode
  /** Under the axis, for the few bars worth naming. */
  tick?: string
}

/**
 * Bars over time: block times, activity per hour. The one pointed at (or touched) stays lit while the
 * rest step back, and its words replace the caption. `onPick` makes them choosable.
 */
export function Bars({
  bars,
  height = 120,
  caption,
  className,
  onPick,
  picked,
  max: given,
}: {
  bars: Bar[]
  height?: number
  caption?: ReactNode
  className?: string
  onPick?: (key: Bar['key']) => void
  picked?: Bar['key'] | null
  /** The top of the scale, when the bars' own maximum would mislead (one bar alone). */
  max?: number
}) {
  const [hover, setHover] = useState<number | null>(null)
  const sums = bars.map((b) => b.values.reduce((s, v) => s + v.value, 0))
  const max = Math.max(1e-9, given ?? 0, ...sums)
  const lit = hover ?? (picked != null ? bars.findIndex((b) => b.key === picked) : -1)
  const ticks = bars.some((b) => b.tick)
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!box.current) return
    const seen = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    seen.observe(box.current)
    return () => seen.disconnect()
  }, [])
  // The names under the axis that fit beside each other, each kept inside the chart's own width.
  const names = useMemo(() => {
    const out: { key: Bar['key']; text: string; left: number }[] = []
    let from = -Infinity
    bars.forEach((b, i) => {
      if (!b.tick || !width) return
      const wide = b.tick.length * 6.1
      const left = Math.min(width - wide, Math.max(0, ((i + 0.5) / bars.length) * width - wide / 2))
      if (left < from) return
      out.push({ key: b.key, text: b.tick, left })
      from = left + wide + 14
    })
    return out
  }, [bars, width])
  return (
    <div ref={box} className={cn('min-w-0', className)}>
      {/* The caption keeps its room while a bar's own words stand in for it, so nothing below moves. */}
      <div className="num relative mb-2 min-h-4 text-xs leading-4 text-muted-foreground">
        <span className={cn(lit >= 0 && bars[lit] && 'invisible')}>{caption}</span>
        {lit >= 0 && bars[lit] && <span className="absolute inset-x-0 bottom-0 truncate text-foreground">{bars[lit].tooltip}</span>}
      </div>
      <div
        className="flex touch-pan-y items-stretch border-b border-foreground/15"
        style={{ height }}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setHover(Math.min(bars.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * bars.length))))
        }}
      >
        {bars.map((b, i) => (
          <div
            key={b.key}
            onClick={onPick ? () => onPick(b.key) : undefined}
            className={cn('flex min-w-0 flex-1 flex-col-reverse justify-start gap-px transition-opacity duration-200', lit >= 0 && lit !== i && 'opacity-35', onPick && 'cursor-pointer')}
          >
            {b.values.map((v, j) =>
              v.value > 0 ? (
                <span
                  key={j}
                  className={cn('mx-auto block w-[72%] max-w-[14px] transition-[height] duration-500 ease-out-expo', j === b.values.findLastIndex((x) => x.value > 0) && 'rounded-t-[3px]', v.className)}
                  // A pixel at least: a count of one must not vanish under a peak of hundreds.
                  style={{ height: `max(1.5px, ${(v.value / max) * 100}%)` }}
                />
              ) : null
            )}
          </div>
        ))}
      </div>
      {ticks && (
        <div className="relative mt-1.5 h-3 font-mono text-[10px] leading-3 text-muted-foreground">
          {names.map((n) => (
            <span key={n.key} className="absolute whitespace-nowrap" style={{ left: n.left }}>
              {n.text}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/** A tiny trend line for table rows, drawn in from the left. */
export function Sparkline({ points, className, up }: { points: number[]; className?: string; up?: boolean }) {
  if (points.length < 2) return <span className={cn('inline-block h-6 w-20', className)} />
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const xy = points.map((p, i) => [(i / (points.length - 1)) * 76 + 2, max === min ? 12 : 21 - ((p - min) / span) * 18] as const)
  const tone = up === undefined ? 'text-foreground' : up ? 'text-bid' : 'text-ask'
  return (
    <svg viewBox="0 0 80 24" aria-hidden className={cn('curve-in h-6 w-20 overflow-visible', tone, className)}>
      <polyline points={xy.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r={1.9} fill="currentColor" />
    </svg>
  )
}
