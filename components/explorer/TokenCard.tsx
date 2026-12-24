'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Trend, type TrendPoint } from '@/components/charts/Trend'
import { RollingNumber, spotlight } from '@/components/motion'
import { TokenAvatar, VerifiedMark } from '@/components/profile/ProfileBits'
import { cn } from '@/lib/utils'
import { assetSymbol } from '@/lib/qrdx/indexed'
import { useTokenMap } from './data'
import { useLine, type TokenRow } from './token-rows'
import { fmtCompact, fmtNum, fmtPct, fmtUsd, toneOf } from './ui'

/** A token at a glance: its price now, its last day, and what traded. Point along the line to read an hour. */
export function TokenCard({ row, className }: { row: TokenRow; className?: string }) {
  const tokens = useTokenMap()
  const { token, usd, last, other, change } = row
  const line = useLine(row.market, row.isBase)
  const [at, setAt] = useState<TrendPoint | null>(null)
  const unit = other ? assetSymbol(other, tokens) : ''
  // The line is in the market's other asset, and is read in it: at today's rate it would not be what it was worth then.
  const inOther = !!at || !usd
  const price = at ? fmtNum(at.v, 6) : usd ? fmtUsd(Number(usd.price)) : last ? fmtNum(last, 6) : null
  return (
    <div data-row={row.href} onPointerMove={spotlight} className={cn('spot flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/30', className)}>
      <div className="flex items-start gap-3 px-4 pt-4">
        <TokenAvatar address={token.token_address === 'QRDX' ? null : token.token_address} symbol={token.symbol} size={32} />
        <span className="min-w-0 flex-1">
          <Link href={row.href} className="flex items-center gap-1 text-sm font-medium leading-tight tracking-tight">
            {token.symbol} <VerifiedMark address={token.token_address} />
          </Link>
          <span className="block truncate text-xs text-muted-foreground">{token.name}</span>
        </span>
        <span className="num text-right text-xs">
          {at ? <span className="text-muted-foreground">{new Date(at.t * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span> : <span className={toneOf(change)}>{change === null ? '' : fmtPct(change)}</span>}
        </span>
      </div>
      <div className="px-4 pt-3 text-xl font-medium tracking-[-0.02em]">
        {price ? <RollingNumber value={price} /> : <span className="text-muted-foreground">No market yet</span>}
        {price && inOther && other && <span className="ml-1.5 text-sm font-normal text-muted-foreground">{unit}</span>}
      </div>
      <Trend points={line ?? []} height={64} up={change === null || change === 0 ? undefined : change > 0} onHover={setAt} className="mt-3" />
      <div className="num flex justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
        <span>{row.trades ? `${row.trades.toLocaleString('en-US')} trades today` : 'No trades today'}</span>
        {row.volume > 0 && (
          <span className="truncate">
            {row.paid != null ? fmtCompact(row.paid, '$') : `${fmtCompact(row.volume)} ${token.symbol}`}
          </span>
        )}
      </div>
    </div>
  )
}
