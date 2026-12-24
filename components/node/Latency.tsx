'use client'

import { useEffect, useMemo, useState } from 'react'
import { Bars, type Bar } from '@/components/charts/Bars'
import { useChain } from '@/components/explorer/ChainProvider'
import { Panel } from '@/components/explorer/ui'
import { RollingNumber, Shimmer } from '@/components/motion'

const KEEP = 60
interface Ping {
  at: number
  /** Null: no answer. */
  ms: number | null
}

/** How long the node takes to answer this browser, asked every two seconds while the page is looked at. */
export function Latency() {
  const { network } = useChain()
  const [pings, setPings] = useState<Ping[]>([])
  useEffect(() => {
    let live = true
    let busy = false
    setPings([])
    const ping = async () => {
      if (busy || document.hidden) return
      busy = true
      const start = performance.now()
      const ok = await fetch(`${network.nodeApiUrl}/healthz`, { cache: 'no-store', signal: AbortSignal.timeout(6000) }).then(
        (r) => r.ok,
        () => false
      )
      busy = false
      if (live) setPings((p) => [...p, { at: Date.now(), ms: ok ? performance.now() - start : null }].slice(-KEEP))
    }
    void ping()
    const t = setInterval(ping, 2000)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [network.nodeApiUrl])

  const good = useMemo(() => pings.flatMap((p) => (p.ms == null ? [] : [p.ms])).sort((a, b) => a - b), [pings])
  const usual = good.length ? good[Math.floor(good.length / 2)] : null
  const worst = good[good.length - 1] ?? 0
  const lost = pings.length - good.length
  const bars: Bar[] = [
    ...Array.from({ length: Math.max(0, KEEP - pings.length) }, (_, i): Bar => ({ key: `e${i}`, values: [], tooltip: 'Not asked yet' })),
    ...pings.map(
      (p): Bar => ({
        key: p.at,
        values: [{ value: p.ms ?? worst, className: p.ms == null ? 'bg-ask' : 'bg-foreground/70', label: 'ms' }],
        tooltip: `${new Date(p.at).toLocaleTimeString()} · ${p.ms == null ? 'no answer' : `${Math.round(p.ms)} ms`}`,
      })
    ),
  ]
  return (
    <Panel title="How fast it answers you" right="Asked every 2 seconds" bodyClassName="p-4 sm:p-5">
      {usual == null && !lost ? (
        <Shimmer className="h-[276px] w-full" />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-3xl font-medium tracking-[-0.03em]">{usual == null ? 'No answer' : <RollingNumber value={`${Math.round(usual)} ms`} />}</div>
              <div className="mt-1 text-xs text-muted-foreground">usually, from where you are</div>
            </div>
            <div className="num text-right text-xs text-muted-foreground">
              {good.length > 0 && (
                <div>
                  between {Math.round(good[0])} and {Math.round(worst)} ms
                </div>
              )}
              <div className={lost ? 'text-ask' : ''}>{lost ? `${lost} of ${pings.length} went unanswered` : `all ${pings.length} answered`}</div>
            </div>
          </div>
          <Bars bars={bars} height={168} caption={`The last ${pings.length < KEEP ? `${pings.length} of ${KEEP}` : KEEP} times`} />
        </>
      )}
    </Panel>
  )
}
