'use client'

import { ArrowUpRight, Flame, HandCoins, Sparkles, Tag, X } from 'lucide-react'
import { AddressLink, BlockLink, TimeAgo } from '@/components/explorer/common'
import { Nothing, Shimmer } from '@/components/motion'
import type { NftEvent } from '@/lib/qrdx/nft-activity'
import { Price } from './NftMedia'

const ICON = { mint: Sparkles, list: Tag, unlist: X, sale: HandCoins, send: ArrowUpRight, burn: Flame }

/** NFT events as sentences, newest first. `subject` names the NFT, for lists of more than one. */
export function NftEvents({ events, subject }: { events: NftEvent[] | null; subject?: (e: NftEvent) => React.ReactNode }) {
  if (!events)
    return (
      <div className="space-y-4 p-5">
        {[92, 84, 96].map((w) => (
          <Shimmer key={w} className="h-7" style={{ width: `${w}%` }} />
        ))}
      </div>
    )
  if (!events.length) return <Nothing title="Nothing yet">Mints by its creator, and listings and sales on the QRDX NFT market, show here.</Nothing>
  return events.map((e, i) => {
    const Icon = ICON[e.kind]
    const what = subject?.(e) ?? 'it'
    return (
      <div key={`${e.tx}:${e.tokenId}:${i}`} data-row={`/tx/${e.tx}`} className="flex min-h-[52px] items-center gap-3 border-b border-foreground/[0.07] px-4 py-2 text-[13px] transition-colors last:border-b-0 sm:px-5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground/[0.07]">
          <Icon className="h-3.5 w-3.5" />
        </span>
        <span className="min-w-0 flex-1 leading-relaxed text-muted-foreground">
          <AddressLink address={e.who} className="align-baseline text-foreground" />{' '}
          {e.kind === 'mint' && <>minted {what}</>}
          {e.kind === 'list' && <>offered {what} for</>}
          {e.kind === 'unlist' && <>took {what} off sale</>}
          {e.kind === 'sale' && <>bought {what} for</>}
          {e.kind === 'send' && <>sent {what}</>}
          {e.kind === 'burn' && <>burned {what}</>} {e.price && e.currency && <Price listing={{ price: e.price, currency: e.currency }} className="font-medium text-foreground" />}
          {e.other && (e.kind === 'sale' || e.other !== e.who) && (
            <>
              {' '}
              {e.kind === 'sale' ? 'from' : 'to'} <AddressLink address={e.other} className="align-baseline" />
            </>
          )}
        </span>
        <span className="shrink-0 text-right text-xs text-muted-foreground">{e.time ? <TimeAgo timestamp={e.time} /> : <BlockLink height={e.height} />}</span>
      </div>
    )
  })
}
