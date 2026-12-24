'use client'

import { BookOpen, Boxes, Github, Keyboard } from 'lucide-react'
import { useChain, useHead, useNodeNow } from '@/components/explorer/ChainProvider'
import { RollingNumber } from '@/components/motion'
import { LINKS } from '@/lib/nav'
import { epochOf, slotAt } from '@/lib/qrdx/consensus'
import { cn } from '@/lib/utils'
import { openKeys } from './Keys'

/** The node clock's slot and epoch, ticking with the slots. */
function SlotReadout() {
  const { clock, finalizedEpoch } = useChain()
  const now = useNodeNow(clock ? Math.min(clock.slotMs, 1000) : 1000)
  if (!clock || !now) return null
  const slot = slotAt(clock, now)
  return (
    <span className="num hidden lg:inline">
      · slot {slot.toLocaleString('en-US')} · epoch {epochOf(clock, slot).toLocaleString('en-US')}
      {finalizedEpoch != null && ` · final to ${finalizedEpoch.toLocaleString('en-US')}`}
    </span>
  )
}

/** Bottom bar: how the page is fed, the network, the chain's tip and clock, and where the data comes from. */
export function StatusBar() {
  const { stream, network } = useChain()
  const height = useHead()
  const state = stream.state
  return (
    <div className="frost sticky bottom-0 z-30 flex h-7 items-center gap-4 border-t border-foreground/10 px-3 text-[11px] text-muted-foreground sm:gap-5">
      <span className="flex items-center gap-1.5" title={stream.error ?? undefined}>
        <span className={cn('h-1.5 w-1.5 rounded-full', state === 'live' ? 'pulse-dot bg-bid text-bid' : state === 'polling' ? 'bg-warn' : state === 'offline' ? 'bg-ask' : 'bg-muted-foreground')} />
        <span className={cn(state === 'offline' && 'text-ask')}>{state === 'live' ? 'Live' : state === 'polling' ? 'Asking every few seconds' : state === 'offline' ? 'Node unreachable' : 'Connecting'}</span>
      </span>
      <span className={cn('font-mono text-[10px] uppercase tracking-[0.12em]', network.type === 'mainnet' ? 'text-foreground' : 'text-warn')}>{network.type}</span>
      {height >= 0 && (
        <span className="flex items-center gap-1.5">
          <Boxes className="h-3 w-3" />
          <RollingNumber instant value={`#${height.toLocaleString('en-US')}`} className="text-foreground/80" />
          <SlotReadout />
        </span>
      )}
      <span className="ml-auto flex items-center gap-4">
        <span className="hidden font-mono md:inline">{network.nodeApiUrl.replace(/^https?:\/\//, '')}</span>
        <button type="button" onClick={openKeys} className="hidden items-center gap-1 hover:text-foreground md:flex" title="Keyboard shortcuts (?)">
          <Keyboard className="h-3 w-3" /> Keys
        </button>
        <a href={LINKS.guide} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-foreground">
          <BookOpen className="h-3 w-3" /> Docs
        </a>
        {network.tradeUrl && (
          <a href={network.tradeUrl} target="_blank" rel="noopener noreferrer" className="hidden hover:text-foreground sm:inline">
            Trade
          </a>
        )}
        <a href={LINKS.source} target="_blank" rel="noopener noreferrer" aria-label="GitHub" className="hidden hover:text-foreground sm:inline">
          <Github className="h-3 w-3" />
        </a>
      </span>
    </div>
  )
}
