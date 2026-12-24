'use client'

import type { ReactNode } from 'react'
import { CARD, LineTabs, RollingNumber, spotlight, Tip } from '@/components/motion'
import { cn } from '@/lib/utils'

export { fmtCompact, fmtNum, fmtPct, fmtUsd, toneOf } from '@/lib/num'

/** A titled surface, the explorer's basic card. `flush` drops the rule under its heading. */
export function Panel({
  title,
  right,
  className,
  bodyClassName,
  flush,
  id,
  children,
}: {
  title?: ReactNode
  right?: ReactNode
  className?: string
  bodyClassName?: string
  flush?: boolean
  id?: string
  children: ReactNode
}) {
  return (
    <section id={id} className={cn(CARD, 'min-w-0', className)}>
      {(title || right) && (
        <div className={cn('flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 sm:px-5', !flush && 'border-b')}>
          {title && <h2 className="text-[13.5px] font-medium tracking-tight">{title}</h2>}
          {right && <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">{right}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

/** Tabs on top of a card. */
export function Tabs<T extends string>({ tabs, value, onChange, label, className }: { tabs: readonly { id: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void; label?: string; className?: string }) {
  return (
    <div className={cn('h-12 border-b px-1 sm:px-2', className)}>
      <LineTabs tabs={tabs} value={value} onChange={onChange} label={label} />
    </div>
  )
}

const TONES = {
  muted: 'border-foreground/12 text-muted-foreground',
  primary: 'border-foreground/25 text-foreground',
  solid: 'border-transparent bg-foreground text-background',
  bid: 'border-bid/30 text-bid',
  ask: 'border-ask/30 text-ask',
  warn: 'border-warn/35 text-warn',
}
export type Tone = keyof typeof TONES

/** A short state or kind, in a hairline capsule. */
export function Pill({ children, tone = 'muted', className, title }: { children: ReactNode; tone?: Tone; className?: string; title?: string }) {
  return (
    <span title={title} className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-[1px] align-middle text-[11px] font-medium leading-[18px]', TONES[tone], className)}>
      {children}
    </span>
  )
}

/** A label and its value. `wrap` lets a long value (a hash) break across lines; `hint` explains the label on hover. */
export function Row({ k, children, wrap = false, hint }: { k: ReactNode; children: ReactNode; wrap?: boolean; hint?: ReactNode }) {
  return (
    <div className="group/row flex items-start justify-between gap-5 border-b border-foreground/[0.07] px-4 py-2.5 text-[13px] last:border-b-0 sm:px-5">
      {hint ? <Hint text={hint}>{k}</Hint> : <span className="shrink-0 text-muted-foreground">{k}</span>}
      <span className={cn('num min-w-0 text-right', wrap ? 'break-all' : 'truncate')}>{children}</span>
    </div>
  )
}

/** A word with a dotted line under it: what it means, on hover or focus. */
export function Hint({ children, text }: { children: ReactNode; text: ReactNode }) {
  return (
    <Tip text={text} side="top">
      <span tabIndex={0} className="shrink-0 cursor-help text-muted-foreground underline decoration-foreground/20 decoration-dotted underline-offset-4 outline-offset-4 transition-colors hover:text-foreground">
        {children}
      </span>
    </Tip>
  )
}

/** One figure on its own card, for a rail or a strip. */
export function Figure({ label, value, sub, className, children }: { label: ReactNode; value: ReactNode; sub?: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <div onPointerMove={spotlight} className={cn('spot rounded-xl border bg-card px-4 py-4 sm:px-5', className)}>
      <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <div className="num mt-2 text-xl font-medium tracking-[-0.02em] sm:text-2xl">{typeof value === 'string' ? <RollingNumber value={value} className="tracking-[-0.02em]" /> : value}</div>
      {sub && <p className="mt-1 text-xs leading-snug text-muted-foreground">{sub}</p>}
      {children}
    </div>
  )
}

/** A share of a whole: a hairline track with ink up to it. */
export function Meter({ value, className, tone = 'bg-foreground' }: { value: number; className?: string; tone?: string }) {
  return (
    <span className={cn('block h-[3px] overflow-hidden rounded-full bg-foreground/10', className)}>
      <span className={cn('block h-full rounded-full transition-[width] duration-700 ease-out-expo', tone)} style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
    </span>
  )
}

/** Column headings and cells every table shares. */
export const TH = 'whitespace-nowrap px-3 py-2.5 font-mono text-[10.5px] font-normal uppercase tracking-[0.1em] text-muted-foreground first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5'
export const TD = 'px-3 py-2.5 first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5'

/** A table that scrolls sideways in its card instead of widening the page. */
export function Table({ head, children, className }: { head: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className={cn('num w-full text-[13px]', className)}>
        <thead>
          <tr className="border-b text-left">{head}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

/** A token's initials disc (native tokens have no logo registry on chain), in ink: QRDX solid, others a tint. */
export function TokenMark({ symbol, size = 36, className }: { symbol: string; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', symbol === 'QRDX' ? 'bg-foreground text-background' : 'bg-foreground/10 text-foreground', className)}
      style={{ width: size, height: size, fontSize: size * 0.32 }}
    >
      {symbol.replace(/^[qw](?=[A-Z])/, '').slice(0, 3).toUpperCase()}
    </span>
  )
}
