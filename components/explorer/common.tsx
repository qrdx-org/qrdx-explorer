'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Check, Copy, Star } from 'lucide-react'
import { CARD, Nothing, PillButton, Shimmer } from '@/components/motion'
import { ProfileAvatar } from '@/components/profile/ProfileBits'
import { useProfile } from '@/lib/profiles/client'
import { formatAddress, formatHash, timeAgo } from '@/lib/format'
import { toggleStar, usePrivateName, useStarred, type KeptKind } from '@/lib/kept'
import { getKnownAddress } from '@/lib/known-addresses'
import { protocolKind } from '@/lib/qrdx/accounts'
import { cn } from '@/lib/utils'
import { useChain, useNow } from './ChainProvider'

/** A link among figures: ink, underlined when pointed at. */
export const INK = 'text-foreground underline decoration-transparent underline-offset-[3px] transition-colors hover:decoration-foreground/50'

export function CopyButton({ value, label = 'Copy', className = '' }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      aria-label={copied ? 'Copied' : label}
      title={copied ? 'Copied' : label}
      className={cn('press inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.07] hover:text-foreground', className || '-my-1')}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        navigator.clipboard?.writeText(value).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        })
      }}
    >
      {copied ? <Check className="h-3 w-3 text-bid" /> : <Copy className="h-3 w-3" />}
    </button>
  )
}

/** Keep something at hand: starred things show in the search, on the home page and under Accounts. */
export function StarButton({ kind, id, label, compact = false, className }: { kind: KeptKind; id: string; label?: string; /** Only the star, for table rows. */ compact?: boolean; className?: string }) {
  const on = useStarred(kind, id)
  return (
    <button
      type="button"
      aria-pressed={on}
      title={on ? 'Starred: kept in this browser' : 'Star it: kept in this browser'}
      aria-label={compact ? (on ? 'Starred' : 'Star it') : undefined}
      onClick={() => toggleStar({ kind, id, label })}
      className={cn(
        'press inline-flex items-center font-medium',
        compact ? 'h-8 w-8 justify-center rounded-full hover:bg-foreground/10' : 'h-9 gap-2 rounded-full border px-3.5 text-[13px]',
        on ? 'border-foreground/40' : 'border-foreground/15 text-muted-foreground hover:border-foreground/40 hover:text-foreground',
        className
      )}
    >
      <Star className={cn('h-3.5 w-3.5 transition-[fill,transform] duration-500 ease-out-expo', on ? 'scale-110 fill-current' : 'fill-transparent')} />
      {!compact && (on ? 'Starred' : 'Star')}
    </button>
  )
}

/**
 * An address, by the best name there is for it: the reader's own private name, a known account's name,
 * the name its owner claimed, else its shortened form. Point at it for a preview (Peek).
 */
export function AddressLink({
  address,
  full = false,
  avatar = false,
  copy = false,
  className = '',
}: {
  address: string | null | undefined
  full?: boolean
  avatar?: boolean
  copy?: boolean
  className?: string
}) {
  // Hooks first: a claimed name shows wherever the address does (docs/PROFILES.md).
  const profile = useProfile('account', address)
  const mine = usePrivateName(address)
  if (!address) return <span className="text-muted-foreground">—</span>
  const known = getKnownAddress(address)
  const claimed = !known && !full ? profile?.profile.name : undefined
  const kind = protocolKind(address)
  const name = mine ?? known?.name ?? claimed
  return (
    <span className={cn('inline-flex min-w-0 max-w-full items-center gap-2 align-middle', className)}>
      {avatar && <ProfileAvatar address={address} profile={known ? null : profile} size={20} fallbackImage={known?.image} />}
      <Link
        href={`/address/${address}`}
        data-peek={`address:${address}`}
        className={cn(INK, 'truncate', name ? 'font-medium' : 'font-mono text-[0.96em]', mine && 'italic')}
        aria-label={name ? `${name}, ${address}` : kind ? `${kind.label} ${address}` : undefined}
      >
        {name ?? (full ? address : formatAddress(address, 8, 6))}
      </Link>
      {copy && <CopyButton value={address} label="Copy address" />}
    </span>
  )
}

export function TxLink({ hash, full = false, className = '' }: { hash: string; full?: boolean; className?: string }) {
  // The index reports genesis allocations' hashes as Python bytes reprs ("b'\\xe9…'"): nothing to link to.
  if (!/^(0x)?[0-9a-fA-F]+$/.test(hash)) return <span className={cn('font-mono text-muted-foreground', className)}>no hash</span>
  return (
    <Link href={`/tx/${hash}`} data-peek={`tx:${hash}`} className={cn(INK, 'truncate font-mono text-[0.96em]', className)}>
      {full ? hash : formatHash(hash, 8, 6)}
    </Link>
  )
}

export function BlockLink({ height, className = '' }: { height: number | null | undefined; className?: string }) {
  if (height == null) return <span className="text-muted-foreground">Pending</span>
  return (
    <Link href={`/block/${height}`} data-peek={`block:${height}`} className={cn(INK, 'num', className)}>
      #{height.toLocaleString('en-US')}
    </Link>
  )
}

/**
 * A relative time that keeps itself current. `timestamp` is unix seconds and may be
 * fractional; `precise` ticks four times a second and shows tenths under a minute.
 */
export function TimeAgo({ timestamp, precise = false }: { timestamp: number | null | undefined; precise?: boolean }) {
  const now = useNow(precise ? 250 : 1000)
  return (
    <span className="num whitespace-nowrap" title={timestamp ? formatPreciseTime(timestamp) : undefined}>
      {now ? timeAgo(timestamp, now, precise) : '—'}
    </span>
  )
}

/** Local date and time with milliseconds, for times known to the millisecond (slot times). */
export function formatPreciseTime(timestampSeconds: number): string {
  const d = new Date(timestampSeconds * 1000)
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour12: false })}.${String(d.getMilliseconds()).padStart(3, '0')}`
}

/** The shape of a list on its way. */
export function RowsLoading({ rows = 8, className }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden className={cn('divide-y divide-foreground/[0.07]', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3 sm:px-5" style={{ opacity: 1 - (i / rows) * 0.75 }}>
          <Shimmer className="h-3.5 w-24" />
          <Shimmer className="h-3.5 flex-1" />
          <Shimmer className="h-3.5 w-16" />
        </div>
      ))}
    </div>
  )
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[220px] items-center justify-center gap-3 text-[13px] text-muted-foreground">
      <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-foreground text-foreground" />
      {label}
    </div>
  )
}

export function ErrorState({ title, error, onRetry }: { title: string; error: string; onRetry?: () => void }) {
  const { network } = useChain()
  return (
    <div className={CARD}>
      <Nothing
        title={title}
        action={
          onRetry && (
            <PillButton variant="outline" onClick={onRetry}>
              Try again
            </PillButton>
          )
        }
      >
        {error}
        <span className="mt-2 block font-mono text-[11px]">{network.nodeApiUrl.replace(/^https?:\/\//, '')}</span>
      </Nothing>
    </div>
  )
}

export function EmptyState({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <Nothing title={title} action={action}>
      {description}
    </Nothing>
  )
}
