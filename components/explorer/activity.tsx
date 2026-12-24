'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Bars, type Bar } from '@/components/charts/Bars'
import { Shimmer } from '@/components/motion'
import { FAMILIES, familyOf, opLabel, type Family } from '@/lib/ops'
import { getActiveNetwork } from '@/lib/qrdx'
import { getLatestTransactions, isOracleVote, type IndexedPage, type IndexedTx } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'
import { AddressLink } from './common'
import { useRecentIndex } from './data'
import { Meter } from './ui'

const PAGE = 500
/** Pages read to begin with: about a second of the node's budget for history reads. */
const FIRST_PAGES = 4

interface Read {
  node: string
  txs: IndexedTx[]
  cursor: string | null
  /** Everything after this time is in `txs` (unix seconds). */
  since: number
  complete: boolean
  busy: boolean
}

const EMPTY: Read = { node: '', txs: [], cursor: null, since: 0, complete: false, busy: false }
let state = EMPTY
const listeners = new Set<() => void>()
const set = (next: Partial<Read>) => {
  state = { ...state, ...next }
  for (const l of listeners) l()
}

async function readBack(pages: number) {
  if (state.busy) return
  const node = getActiveNetwork().nodeApiUrl
  if (state.node !== node) state = { ...EMPTY, node }
  set({ busy: true })
  try {
    for (let i = 0; i < pages && !state.complete; i++) {
      const page: IndexedPage = await getLatestTransactions({ limit: PAGE, cursor: state.cursor })
      if (state.node !== node) return
      const real = page.transactions.filter((t) => t.kind !== 'genesis')
      set({ txs: [...state.txs, ...real], cursor: page.next_cursor, complete: !page.next_cursor, since: real[real.length - 1]?.timestamp ?? state.since })
    }
  } catch {
    // What was read stays; the next call goes on from there.
  } finally {
    set({ busy: false })
  }
}

/**
 * The chain's latest transactions, a few thousand of them, shared by every chart on the site and kept
 * current from the page-wide feed. The index is read by count, not by time, so `since` says how far
 * back they reach: nothing before it may be drawn as zero.
 */
export function useActivity() {
  const read = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => state,
    () => EMPTY
  )
  const recent = useRecentIndex()
  useEffect(() => {
    if (state.node !== getActiveNetwork().nodeApiUrl || !state.txs.length) void readBack(FIRST_PAGES)
  }, [])
  // Newer ones join at the front; if the feed has moved on past what was read, start again.
  useEffect(() => {
    const top = state.txs[0]
    if (!recent?.txs.length || !top || state.busy) return
    const fresh = recent.txs.filter((t) => t.block_height > top.block_height || (t.block_height === top.block_height && t.position > top.position))
    if (!fresh.length) return
    if (fresh.length === recent.txs.length) {
      state = { ...EMPTY, node: state.node }
      void readBack(FIRST_PAGES)
    } else set({ txs: [...fresh, ...state.txs] })
  }, [recent])
  return { ...read, more: () => void readBack(FIRST_PAGES) }
}

const STEPS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 604_800, 2_592_000]
export const spanWords = (s: number) => (s < 90 ? `${Math.round(s)} seconds` : s < 5400 ? `${Math.round(s / 60)} minutes` : s < 172_800 ? `${(s / 3600).toFixed(s < 36_000 ? 1 : 0)} hours` : `${Math.round(s / 86_400)} days`)
export const reachOf = (a: { since: number }) => (a.since ? spanWords(Date.now() / 1000 - a.since) : '')

/**
 * Time from `since` to now cut into at most `count` even stretches, and how to write their edges. The
 * first begins whole (a half-read one would look quieter than it was), unless `whole` says that nothing
 * came before it.
 */
export function stretches(since: number, count: number, whole = false) {
  const now = Math.floor(Date.now() / 1000)
  const step = STEPS.find((s) => (now - since) / s <= count - 1) ?? 2_592_000
  const last = Math.floor(now / step)
  const first = Math.max(last - count + 1, whole ? Math.floor(since / step) : Math.ceil(since / step))
  const long = now - since > 86_400
  const clock = (s: number) => {
    const d = new Date(s * 1000)
    const day = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    if (step >= 86_400) return day
    const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', ...(step < 60 ? { second: '2-digit' } : {}) })
    return long ? `${day}, ${time}` : time
  }
  return { step, first, last, clock }
}

export interface ActivityWindow {
  from: number
  to: number
}

/**
 * What people did, over the time that has been read: a bar per stretch of time, its failed ones in red.
 * Validators' price votes are left out; they never stop and say nothing about use. `onPick` opens a stretch.
 */
export function ActivityChart({ height = 120, count = 48, family, onPick, picked, className }: { height?: number; count?: number; family?: Family | null; onPick?: (w: ActivityWindow) => void; picked?: ActivityWindow | null; className?: string }) {
  const { txs, since, busy, more, complete } = useActivity()
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 5000)
    return () => clearInterval(t)
  }, [])
  const { bars, step } = useMemo(() => {
    const { step, first, last, clock } = stretches(since, count)
    const ok = new Map<number, number>()
    const bad = new Map<number, number>()
    for (const t of txs) {
      if (isOracleVote(t) || (family && familyOf(t) !== family)) continue
      const k = Math.floor(t.timestamp / step)
      const m = t.status === 'failed' ? bad : ok
      m.set(k, (m.get(k) ?? 0) + 1)
    }
    const n = last - first + 1
    const bars: Bar[] = Array.from({ length: Math.max(0, n) }, (_, i) => {
      const k = first + i
      const good = ok.get(k) ?? 0
      const failed = bad.get(k) ?? 0
      return {
        key: k,
        values: [
          { value: good, className: 'bg-foreground/75', label: 'went through' },
          { value: failed, className: 'bg-ask', label: 'failed' },
        ],
        tooltip: `${clock(k * step)} – ${clock((k + 1) * step)} · ${good + failed} transaction${good + failed === 1 ? '' : 's'}${failed ? `, ${failed} failed` : ''}`,
        tick: i % Math.max(1, Math.round(n / 4)) === 0 && i < n - 3 ? clock(k * step) : undefined,
      }
    })
    return { bars, step }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txs, since, count, family, tick])

  if (!txs.length) return <Shimmer className={cn('w-full', className)} style={{ height: height + 42 }} />
  return (
    <div className={className}>
      <Bars
        bars={bars}
        height={height}
        picked={picked ? picked.from / step : null}
        onPick={onPick ? (k) => onPick({ from: Number(k) * step, to: (Number(k) + 1) * step }) : undefined}
        caption={
          <>
            The last {reachOf({ since })}, {spanWords(step).replace(/^1 (\w+?)s?$/, 'a $1')} a bar
          </>
        }
      />
      {!complete && (
        <button type="button" onClick={more} disabled={busy} className="mt-2 text-xs text-muted-foreground underline decoration-foreground/25 underline-offset-4 hover:text-foreground disabled:opacity-60">
          {busy ? 'Reading further back…' : 'Look further back'}
        </button>
      )}
    </div>
  )
}

/** The commonest things people did, longest first. Choosing one narrows the list beside it. */
export function OpsBreakdown({ limit = 8, picked, onPick }: { limit?: number; picked?: string | null; onPick?: (op: string) => void }) {
  const { txs } = useActivity()
  const ops = useMemo(() => {
    const m = new Map<string, { n: number; failed: number }>()
    for (const t of txs) {
      if (isOracleVote(t)) continue
      const k = opLabel(t)
      const at = m.get(k) ?? { n: 0, failed: 0 }
      at.n++
      if (t.status === 'failed') at.failed++
      m.set(k, at)
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, limit)
  }, [txs, limit])
  if (!txs.length) return <div className="space-y-4">{Array.from({ length: 6 }, (_, i) => <Shimmer key={i} className="h-5" style={{ width: `${100 - i * 12}%` }} />)}</div>
  if (!ops.length) return <p className="text-[13px] text-muted-foreground">Only validators’ price votes lately.</p>
  const Tag = onPick ? 'button' : 'div'
  return (
    <div className="-mx-2">
      {ops.map(([k, v]) => (
        <Tag key={k} {...(onPick ? { type: 'button' as const, onClick: () => onPick(k), 'aria-pressed': picked === k } : {})} className={cn('block w-full rounded-lg px-2 py-1.5 text-left text-[13px] transition-[background-color,opacity]', onPick && 'hover:bg-foreground/[0.05]', picked && picked !== k && 'opacity-45', picked === k && 'bg-foreground/[0.06]')}>
          <span className="flex justify-between gap-3">
            <span className="truncate">{k}</span>
            <span className="num text-muted-foreground">
              {v.failed > 0 && <span className="mr-2 text-ask">{v.failed} failed</span>}
              {v.n.toLocaleString('en-US')}
            </span>
          </span>
          <Meter value={v.n / ops[0][1].n} className="mt-1.5" />
        </Tag>
      ))}
    </div>
  )
}

/** Who sent the most, over what has been read. */
export function MostActive({ limit = 5 }: { limit?: number }) {
  const { txs } = useActivity()
  const top = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of txs) if (!isOracleVote(t) && t.sender) m.set(t.sender, (m.get(t.sender) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit)
  }, [txs, limit])
  if (!top.length) return null
  return (
    <div>
      <p className="mb-2 text-xs text-muted-foreground">Most active accounts</p>
      {top.map(([a, n]) => (
        <div key={a} className="flex items-center justify-between gap-3 py-1.5 text-[13px]">
          <AddressLink address={a} avatar />
          <span className="num text-muted-foreground">{n.toLocaleString('en-US')}</span>
        </div>
      ))}
    </div>
  )
}

export function useActivityFigures() {
  const a = useActivity()
  return useMemo(() => {
    const people = a.txs.filter((t) => !isOracleVote(t))
    const families = new Map<Family, number>()
    for (const t of people) families.set(familyOf(t), (families.get(familyOf(t)) ?? 0) + 1)
    return {
      ready: a.txs.length > 0,
      reach: reachOf(a),
      people: people.length,
      votes: a.txs.length - people.length,
      failed: people.filter((t) => t.status === 'failed').length,
      senders: new Set(people.map((t) => t.sender)).size,
      busiest: [...families.entries()].sort((x, y) => y[1] - x[1])[0],
      families: FAMILIES,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.txs, a.since])
}
