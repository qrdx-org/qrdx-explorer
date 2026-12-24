'use client'

import { useId, useState } from 'react'
import { cn } from '@/lib/utils'

export interface TrendPoint {
  /** Unix seconds. */
  t: number
  v: number
}

/**
 * A line over time that fills its box, with a soft floor under it. Point at it to read a moment:
 * `onHover` gets the point, so the figure it belongs to can show that value instead of the newest.
 */
export function Trend({ points, height = 72, up, className, onHover }: { points: TrendPoint[]; height?: number; up?: boolean; className?: string; onHover?: (p: TrendPoint | null) => void }) {
  const id = useId().replace(/[^a-z0-9]/gi, '')
  const [at, setAt] = useState<number | null>(null)
  if (points.length < 2) return <div className={className} style={{ height }} />
  const lo = Math.min(...points.map((p) => p.v))
  const hi = Math.max(...points.map((p) => p.v))
  const t0 = points[0].t
  const span = points[points.length - 1].t - t0 || 1
  const x = (p: TrendPoint) => ((p.t - t0) / span) * 100
  const y = (p: TrendPoint) => (hi === lo ? 50 : 92 - ((p.v - lo) / (hi - lo)) * 84)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(2)} ${y(p).toFixed(2)}`).join('')
  const mark = at === null ? null : points[at]
  const pick = (i: number | null) => {
    setAt(i)
    onHover?.(i === null ? null : points[i])
  }
  return (
    <div
      className={cn('relative touch-pan-y', up === undefined ? 'text-foreground' : up ? 'text-bid' : 'text-ask', className)}
      style={{ height }}
      onPointerLeave={() => pick(null)}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        const t = t0 + ((e.clientX - r.left) / r.width) * span
        let best = 0
        for (let i = 1; i < points.length; i++) if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i
        if (best !== at) pick(best)
      }}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="curve-in h-full w-full overflow-visible">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.16" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line}L100 100L0 100Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {mark && (
        <>
          <span className="pointer-events-none absolute inset-y-0 w-px bg-foreground/25" style={{ left: `${x(mark)}%` }} />
          <span className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current ring-2 ring-card" style={{ left: `${x(mark)}%`, top: `${y(mark)}%` }} />
        </>
      )}
    </div>
  )
}
