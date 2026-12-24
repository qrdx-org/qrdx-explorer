'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronsRight } from 'lucide-react'
import type { ExplorerBlock } from '@/lib/qrdx/api'
import { slotStartMs } from '@/lib/qrdx/consensus'
import { timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useChain, useHead } from './ChainProvider'
import { useHeaders, useLiveBlocks } from './hooks'

/** CSS px per slot, and between the dots of a block's column. */
const SLOT_W = 14
const PITCH = 4.6
/** Room right of the newest slot for the "now" mark. */
const NOW_MARGIN = 44

/** A theme token ("0 0% 98%") as `r, g, b`, for the canvas. */
export function tokenRgb(name: string): string {
  const [h, s, l] = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/).map(parseFloat)
  const sat = (s || 0) / 100
  const lig = (l || 0) / 100
  const k = (n: number) => (n + (h || 0) / 30) % 12
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n: number) => Math.round(255 * (lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))))
  return `${f(0)}, ${f(8)}, ${f(4)}`
}

const isVote = (t: ExplorerBlock['transactions'][number]) => t.exchange?.op_type === 25
/** People's transactions in a block, apart from the validators' own price votes. */
export function blockWork(b: ExplorerBlock): { people: number; votes: number } {
  const all = b.nativeTxCount + (b.evmTxCount ?? 0) + (b.exchangeTxCount ?? 0)
  const votes = b.transactions.filter(isVote).length
  // The reward that comes with a block is not something anyone did.
  const rewards = b.transactions.filter((t) => t.kind === 'coinbase').length
  return { people: Math.max(0, all - votes - rewards), votes }
}

interface Hover {
  x: number
  slot: number
  block: ExplorerBlock | null
}

/**
 * The chain as a tape of slots, scrolling with the node's clock: each slot one column, a block a
 * stack of dots (taller for more transactions), a missed slot an empty ring, a slot not read yet
 * a faint dot. Finalized epochs print solid, the rest lighter; epochs are marked where they begin.
 *
 * Point at a block to see it, click to open it, and drag the tape (or use the arrow keys) to go back
 * in time: the blocks that come into view are read from the node as they do.
 */
export function ChainTape({ className }: { className?: string }) {
  const { clock, clockOffsetMs, finalizedEpoch } = useChain()
  const head = useHead(1000)
  const router = useRouter()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [hover, setHover] = useState<Hover | null>(null)
  const [columns, setColumns] = useState(64)
  /** Slots between the tape's right end and now, in steps: what to read next. */
  const [behind, setBehind] = useState(0)
  const { blocks } = useLiveBlocks(behind < 40 ? Math.min(200, columns + 4) : 1)

  // The past in view. A slot without a block is rare, so heights are counted back from the newest one,
  // with room either side for those that were missed.
  const past = useMemo(() => {
    if (!behind || head < 0) return []
    const top = Math.floor((head - behind) / 32) * 32 + 64
    return Array.from({ length: columns + 112 }, (_, i) => top - i).filter((h) => h >= 0 && h <= head)
  }, [behind, head, columns])
  const read = useHeaders(past, 1)

  const bySlot = useMemo(() => {
    const m = new Map<number, ExplorerBlock>()
    for (const b of blocks) if (b.block?.slot != null) m.set(b.block.slot, b.block)
    for (const b of read.values()) if (b.slot != null) m.set(b.slot, b)
    return m
  }, [blocks, read])
  // A slot is missed only between two blocks read at consecutive heights: a gap beside a block
  // not read yet is unknown, not missed.
  const missed = useMemo(() => {
    const list = [...bySlot.values()].sort((a, b) => a.height - b.height)
    const out = new Set<number>()
    for (let i = 1; i < list.length; i++) if (list[i].height === list[i - 1].height + 1) for (let s = list[i - 1].slot! + 1; s < list[i].slot!; s++) out.add(s)
    return out
  }, [bySlot])

  // The draw loop reads the latest data from here, so it never restarts.
  const live = useRef({ bySlot, missed, clock, clockOffsetMs, finalizedEpoch, hoverSlot: null as number | null, seen: new Map<number, number>() })
  /** Where the reader has dragged the tape to, and how fast it is still going. */
  const view = useRef({ offset: 0, speed: 0, target: null as number | null, dragging: false })
  useEffect(() => {
    const l = live.current
    const now = performance.now()
    for (const s of bySlot.keys()) if (!l.seen.has(s)) l.seen.set(s, l.bySlot.size ? now : now - 1000)
    Object.assign(l, { bySlot, missed, clock, clockOffsetMs, finalizedEpoch })
    if (l.seen.size > 2000) for (const k of [...l.seen.keys()].slice(0, 800)) if (!bySlot.has(k)) l.seen.delete(k)
  }, [bySlot, missed, clock, clockOffsetMs, finalizedEpoch])

  const nowSlot = useCallback(() => {
    const l = live.current
    return l.clock ? (Date.now() - l.clockOffsetMs - l.clock.genesisMs) / l.clock.slotMs : 0
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let raf = 0
    let visible = true
    let ink = tokenRgb('--foreground')
    let w = 0
    let h = 0

    const resize = () => {
      const r = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = r.width
      h = r.height
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      setColumns(Math.ceil(w / SLOT_W))
    }

    const draw = () => {
      const l = live.current
      ctx.clearRect(0, 0, w, h)
      if (!l.clock || !w) return
      const now = nowSlot()
      const right = now - view.current.offset
      const base = h - 22
      const xOf = (s: number) => w - NOW_MARGIN - (right - (s + 0.5)) * SLOT_W
      const finalUpTo = l.finalizedEpoch != null ? (l.finalizedEpoch + 1) * l.clock.slotsPerEpoch - 1 : -1
      const first = Math.max(0, Math.floor(right - (w - NOW_MARGIN) / SLOT_W) - 1)
      const last = Math.min(Math.floor(now), Math.ceil(right + NOW_MARGIN / SLOT_W))
      const t = performance.now()
      const maxDots = Math.floor((base - 10) / PITCH)
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace'

      for (let s = first; s <= last; s++) {
        const x = xOf(s)
        // Older slots fade toward the left edge; in the past, the right edge fades too.
        const edge = Math.min(1, Math.max(0, (x - 8) / 140)) * (view.current.offset > 1 ? Math.min(1, Math.max(0, (w - x) / 60)) : 1)
        if (s % l.clock.slotsPerEpoch === 0) {
          ctx.fillStyle = `rgba(${ink}, ${0.22 * edge})`
          for (let y = 6; y < base; y += 6) ctx.fillRect(x - SLOT_W / 2, y, 1, 2)
          ctx.fillStyle = `rgba(${ink}, ${0.55 * edge})`
          ctx.fillText(`epoch ${Math.floor(s / l.clock.slotsPerEpoch).toLocaleString('en-US')}`, x - SLOT_W / 2 + 4, h - 6)
        }
        const b = l.bySlot.get(s)
        const final = s <= finalUpTo
        if (b) {
          const { people, votes } = blockWork(b)
          const n = Math.min(maxDots, 3 + Math.min(16, people * 3) + Math.min(2, votes))
          // A block that just arrived rises into place.
          const grow = Math.min(1, (t - (l.seen.get(s) ?? 0)) / 420)
          const shown = Math.max(1, Math.round(n * (1 - (1 - grow) ** 3)))
          const lit = l.hoverSlot === s
          ctx.fillStyle = `rgba(${ink}, ${(lit ? 1 : people ? (final ? 0.95 : 0.8) : final ? 0.5 : 0.34) * edge})`
          ctx.beginPath()
          for (let i = 0; i < shown; i++) {
            const y = base - i * PITCH
            ctx.moveTo(x + 1.8, y)
            ctx.arc(x, y, 1.8, 0, Math.PI * 2)
          }
          ctx.fill()
        } else if (l.missed.has(s)) {
          // Between blocks read: a slot that passed without one.
          ctx.strokeStyle = `rgba(${ink}, ${0.45 * edge})`
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.arc(x, base, 2.2, 0, Math.PI * 2)
          ctx.stroke()
        } else {
          ctx.fillStyle = `rgba(${ink}, ${0.16 * edge})`
          ctx.beginPath()
          ctx.arc(x, base, 1.2, 0, Math.PI * 2)
          ctx.fill()
        }
        if (l.hoverSlot === s) {
          ctx.fillStyle = `rgba(${ink}, 0.07)`
          ctx.fillRect(x - SLOT_W / 2, 0, SLOT_W, base + 6)
        }
      }
      // The finalized stretch: a solid baseline; after it, dashed.
      const end = Math.min(w, xOf(Math.floor(now)) + SLOT_W / 2)
      const fx = Math.min(xOf(finalUpTo) + SLOT_W / 2, end)
      ctx.fillStyle = `rgba(${ink}, 0.5)`
      ctx.fillRect(0, base + 6, Math.max(0, fx), 1)
      for (let x = Math.max(0, fx); x < end; x += 5) ctx.fillRect(x, base + 6, 2, 1)
      // Now.
      const nx = xOf(now) + SLOT_W / 2 + SLOT_W / 2
      if (nx < w) {
        ctx.fillStyle = `rgba(${ink}, 0.8)`
        ctx.fillRect(nx, 4, 1, base + 2)
        ctx.fillText('now', nx + 5, 12)
      }
    }

    let last = 0
    let told = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const v = view.current
      const moving = v.dragging || v.target !== null || Math.abs(v.speed) > 0.002
      if (now - last < (moving ? 12 : 33)) return
      const dt = Math.min(50, now - last)
      last = now
      if (v.target !== null) {
        v.offset += (v.target - v.offset) * (1 - Math.exp(-dt / 90))
        if (Math.abs(v.target - v.offset) < 0.2) Object.assign(v, { offset: v.target, target: null })
      } else if (!v.dragging && v.speed) {
        // It glides on a little after being let go.
        v.offset += v.speed * dt
        v.speed *= Math.exp(-dt / 260)
        if (Math.abs(v.speed) < 0.002) v.speed = 0
      }
      const most = Math.max(0, nowSlot() - 8)
      if (v.offset < 0 || v.offset > most) Object.assign(v, { offset: Math.min(most, Math.max(0, v.offset)), speed: 0 })
      if (now - told > 160) {
        told = now
        setBehind(Math.floor(v.offset / 8) * 8)
      }
      draw()
    }
    const start = () => {
      cancelAnimationFrame(raf)
      if (visible && !document.hidden) raf = requestAnimationFrame(loop)
    }
    resize()
    const ro = new ResizeObserver(() => (resize(), draw()))
    ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => ((visible = e.isIntersecting), start()))
    io.observe(canvas)
    document.addEventListener('visibilitychange', start)
    const mo = new MutationObserver(() => (ink = tokenRgb('--foreground')))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    start()
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      mo.disconnect()
      document.removeEventListener('visibilitychange', start)
    }
  }, [nowSlot])

  const slotUnder = (clientX: number) => {
    const canvas = canvasRef.current
    if (!live.current.clock || !canvas) return null
    const r = canvas.getBoundingClientRect()
    const now = nowSlot()
    const s = Math.floor(now - view.current.offset - (r.width - NOW_MARGIN - (clientX - r.left)) / SLOT_W + 0.5)
    return s > now || s < 0 ? null : { slot: s, x: clientX - r.left }
  }
  const drag = useRef<{ x: number; from: number; at: number; lastX: number; moved: boolean } | null>(null)

  const width = columns * SLOT_W
  const work = hover?.block ? blockWork(hover.block) : null
  return (
    <div className={cn('relative select-none', className)}>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label="The chain’s slots and blocks, live. Left and right arrow keys move through time; Home returns to now."
        className={cn('h-full w-full touch-pan-y rounded-md outline-offset-4', hover?.block ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing')}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, from: view.current.offset, at: performance.now(), lastX: e.clientX, moved: false }
          Object.assign(view.current, { speed: 0, target: null })
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (d) {
            if (!d.moved && Math.abs(e.clientX - d.x) < 4) return
            d.moved = true
            const now = performance.now()
            const v = view.current
            v.dragging = true
            v.speed = v.speed * 0.6 + ((e.clientX - d.lastX) / SLOT_W / Math.max(1, now - d.at)) * 0.4
            d.lastX = e.clientX
            d.at = now
            v.offset = Math.max(0, d.from + (e.clientX - d.x) / SLOT_W)
            live.current.hoverSlot = null
            setHover(null)
            return
          }
          const at = slotUnder(e.clientX)
          live.current.hoverSlot = at?.slot ?? null
          setHover(at ? { x: at.x, slot: at.slot, block: live.current.bySlot.get(at.slot) ?? null } : null)
        }}
        onPointerUp={(e) => {
          const d = drag.current
          drag.current = null
          view.current.dragging = false
          if (d && performance.now() - d.at > 80) view.current.speed = 0
          if (d && !d.moved) {
            const at = slotUnder(e.clientX)
            const b = at && live.current.bySlot.get(at.slot)
            if (b) router.push(`/block/${b.height}`)
          }
        }}
        onPointerCancel={() => ((drag.current = null), (view.current.dragging = false))}
        onPointerLeave={() => !drag.current && ((live.current.hoverSlot = null), setHover(null))}
        onKeyDown={(e) => {
          const v = view.current
          const from = v.target ?? v.offset
          const to = e.key === 'ArrowLeft' ? from + (e.shiftKey ? 32 : 8) : e.key === 'ArrowRight' ? Math.max(0, from - (e.shiftKey ? 32 : 8)) : e.key === 'Home' || e.key === 'End' ? 0 : null
          if (to === null) return
          e.preventDefault()
          Object.assign(v, { target: to, speed: 0 })
        }}
      />
      {behind > 0 && (
        <button type="button" onClick={() => Object.assign(view.current, { target: 0, speed: 0 })} className="press pop absolute right-0 top-0 flex h-7 items-center gap-1.5 rounded-full border border-foreground/20 bg-background px-3 text-xs font-medium hover:border-foreground/50">
          Back to now <ChevronsRight className="h-3.5 w-3.5" />
        </button>
      )}
      {hover && (
        <div className="menu pointer-events-none absolute top-0 z-10 -translate-x-1/2 -translate-y-[calc(100%+6px)] whitespace-nowrap px-3 py-2 text-xs" style={{ left: Math.min(Math.max(hover.x, 96), Math.max(96, width - 96)) }}>
          {hover.block ? (
            <>
              <span className="num block text-[13px] font-medium">Block #{hover.block.height.toLocaleString('en-US')}</span>
              <span className="num text-muted-foreground">
                {work!.people ? `${work!.people} transaction${work!.people === 1 ? '' : 's'}` : work!.votes ? 'price votes only' : 'nothing in it'}
                {clock && ` · ${timeAgo((slotStartMs(clock, hover.slot) + clockOffsetMs) / 1000, Date.now(), true)}`}
              </span>
            </>
          ) : (
            <span className="num">
              Slot {hover.slot.toLocaleString('en-US')} <span className="text-muted-foreground">· {missed.has(hover.slot) ? 'passed without a block' : 'being read'}</span>
            </span>
          )}
        </div>
      )}
    </div>
  )
}

/** What the tape's marks mean. */
export function TapeKey({ className }: { className?: string }) {
  return (
    <p className={cn('flex flex-wrap gap-x-5 gap-y-1 font-mono text-[10.5px] text-muted-foreground', className)}>
      <span>● a block, taller with more transactions</span>
      <span>○ a slot with no block</span>
      <span>━ final · ┅ waiting</span>
      <span className="text-foreground/80">drag it back in time, click a block to open it</span>
    </p>
  )
}
