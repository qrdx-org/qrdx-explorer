'use client'

import Link from 'next/link'
import { Hash, Star } from 'lucide-react'
import { ProfileAvatar, TokenAvatar } from '@/components/profile/ProfileBits'
import { formatAddress, formatHash } from '@/lib/format'
import { keptHref, nameIn, useKept, type KeptItem } from '@/lib/kept'
import { useTokenMap } from './data'
import { cn } from '@/lib/utils'

/** What the reader starred, or failing that opened lately, as chips that lead back to it. Kept on this device only. */
export function KeptShelf({ className }: { className?: string }) {
  const kept = useKept()
  const starred = kept.stars.length > 0
  const items = (starred ? kept.stars : kept.recent).slice(0, 10)
  if (!items.length) return null
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">
        {starred && <Star className="h-3 w-3 fill-current" />}
        {starred ? 'Starred' : 'Opened lately'}
      </span>
      <div className="no-bar -my-1 flex min-w-0 gap-1.5 overflow-x-auto py-1">
        {items.map((i) => (
          <Chip key={`${i.kind}:${i.id}`} item={i} name={nameIn(kept, i.id)} />
        ))}
      </div>
    </div>
  )
}

function Chip({ item, name }: { item: KeptItem; name?: string }) {
  const token = useTokenMap().get(item.id.toLowerCase())
  const account = item.kind === 'address' || item.kind === 'token'
  return (
    <Link
      href={keptHref(item)}
      data-peek={`${account ? 'address' : item.kind}:${item.id}`}
      className="press flex h-8 shrink-0 items-center gap-2 rounded-full border border-foreground/12 bg-card pl-1.5 pr-3 text-xs hover:border-foreground/40"
    >
      {token ? (
        <TokenAvatar address={item.id} symbol={token.symbol} size={20} />
      ) : account ? (
        <ProfileAvatar address={item.id} profile={null} size={20} className="rounded-full" />
      ) : (
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-foreground/10">
          <Hash className="h-3 w-3" />
        </span>
      )}
      <span className="max-w-[11rem] truncate">{name ?? token?.symbol ?? item.label ?? (item.kind === 'block' ? `Block #${Number(item.id).toLocaleString('en-US')}` : item.kind === 'tx' ? formatHash(item.id, 6, 4) : formatAddress(item.id, 6, 4))}</span>
    </Link>
  )
}
