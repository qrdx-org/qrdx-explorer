'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Loader2 } from 'lucide-react'
import { findBlockAt } from '@/lib/qrdx/find'
import { cn } from '@/lib/utils'
import { useChain, useHead } from './ChainProvider'

const BACK = [
  { label: 'An hour ago', s: 3600 },
  { label: 'Yesterday', s: 86_400 },
  { label: 'A week ago', s: 7 * 86_400 },
]

const local = (ms: number) => {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

/** Go to a block by its number, or to the one that was being made at a moment. */
export function GoTo({ className }: { className?: string }) {
  const router = useRouter()
  const { clock, clockOffsetMs } = useChain()
  const head = useHead(1000)
  const [n, setN] = useState('')
  const [when, setWhen] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const open = async (ms: number, key: string) => {
    if (!clock || head < 0) return
    setBusy(key)
    setError(null)
    try {
      const node = ms - clockOffsetMs
      if (node < clock.genesisMs) return router.push('/block/0')
      router.push(`/block/${await findBlockAt(clock, node, head)}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That moment could not be found')
    } finally {
      setBusy(null)
    }
  }
  const go = 'press flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-foreground/15 text-muted-foreground hover:border-foreground/40 hover:text-foreground disabled:opacity-40'
  const age = clock ? Date.now() - clock.genesisMs : Infinity
  return (
    <div className={cn('space-y-4', className)}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const h = Number(n.replace(/\D/g, ''))
          if (n) router.push(`/block/${h}`)
        }}
      >
        <label htmlFor="goto-number" className="text-xs text-muted-foreground">
          Block number
        </label>
        <div className="mt-1.5 flex gap-2">
          <input id="goto-number" inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} placeholder={head >= 0 ? `0 to ${head.toLocaleString('en-US')}` : 'Number'} className="field num h-9 min-w-0 flex-1 px-3 text-sm" />
          <button type="submit" disabled={!n} aria-label="Open this block" className={go}>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </form>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (when) void open(new Date(when).getTime(), 'when')
        }}
      >
        <label htmlFor="goto-time" className="text-xs text-muted-foreground">
          The block made at
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            id="goto-time"
            type="datetime-local"
            value={when}
            min={clock ? local(clock.genesisMs) : undefined}
            max={local(Date.now())}
            onChange={(e) => setWhen(e.target.value)}
            className="field num h-9 min-w-0 flex-1 px-3 text-sm dark:[color-scheme:dark]"
          />
          <button type="submit" disabled={!when || !!busy} aria-label="Find the block made then" className={go}>
            {busy === 'when' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
          </button>
        </div>
      </form>
      <div className="flex flex-wrap gap-1.5">
        {BACK.filter((b) => b.s * 1000 < age).map((b) => (
          <button key={b.label} type="button" disabled={!!busy || !clock} onClick={() => void open(Date.now() - b.s * 1000, b.label)} className="press flex h-7 items-center gap-1.5 rounded-full border border-foreground/15 px-3 text-xs text-muted-foreground hover:border-foreground/40 hover:text-foreground">
            {busy === b.label && <Loader2 className="h-3 w-3 animate-spin" />}
            {b.label}
          </button>
        ))}
        <button type="button" onClick={() => router.push('/block/0')} className="press h-7 rounded-full border border-foreground/15 px-3 text-xs text-muted-foreground hover:border-foreground/40 hover:text-foreground">
          The very first
        </button>
      </div>
      {error && <p className="text-xs text-ask">{error}</p>}
    </div>
  )
}
