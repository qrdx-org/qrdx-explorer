'use client'

import { useState } from 'react'
import Link from 'next/link'
import { INK } from '@/components/explorer/common'
import { Panel, fmtNum, fmtPct, fmtUsd, toneOf } from '@/components/explorer/ui'
import { Nothing, Shimmer } from '@/components/motion'
import { TokenAvatar, VerifiedMark } from '@/components/profile/ProfileBits'
import { assetSymbol, tradeLink } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'
import type { Account } from './useAccount'

/** One ink, in steps: the largest holding darkest. */
const SHADES = [0.92, 0.56, 0.36, 0.24, 0.16, 0.1]
const shade = (i: number) => `hsl(var(--foreground) / ${SHADES[Math.min(i, SHADES.length - 1)]})`

/** What the account holds: a bar of its shares over a row for each, the two lit together. */
export function AccountHoldings({ account, className }: { account: Account; className?: string }) {
  const { holdings, tokens, counted } = account
  const [lit, setLit] = useState<string | null>(null)
  const total = holdings.reduce((s, h) => s + (h.usd ?? 0), 0)
  const priced = holdings.filter((h) => (h.usd ?? 0) > 0)
  const unpriced = holdings.length - holdings.filter((h) => h.usd !== null).length
  return (
    <Panel title="What it holds" right={total > 0 ? <span className="num">{fmtUsd(total)}</span> : undefined} className={className}>
      {!counted && !holdings.length ? (
        <div className="space-y-4 p-5">
          {[100, 82, 64].map((w) => (
            <Shimmer key={w} className="h-8" style={{ width: `${w}%` }} />
          ))}
        </div>
      ) : !holdings.length ? (
        <Nothing title="It holds nothing">Neither QRDX nor any token on the chain.</Nothing>
      ) : (
        <div onPointerLeave={() => setLit(null)}>
          {priced.length > 1 && (
            <div className="px-4 pb-1 pt-5 sm:px-5">
              <div className="flex h-2.5 gap-[2px]">
                {priced.map((h, i) => (
                  <span
                    key={h.asset}
                    onPointerEnter={() => setLit(h.asset)}
                    className={cn('h-full rounded-[2px] transition-opacity duration-200 first:rounded-l-full last:rounded-r-full', lit && lit !== h.asset && 'opacity-30')}
                    style={{ width: `max(3px, ${(h.usd! / total) * 100}%)`, background: shade(i) }}
                  />
                ))}
              </div>
            </div>
          )}
          {holdings.map((h) => {
            const native = h.asset === 'QRDX'
            const sym = native ? 'QRDX' : assetSymbol(h.asset, tokens)
            const at = priced.indexOf(h)
            const href = native ? tradeLink('/trade/qrdx/usdc') : `/address/${h.asset}`
            return (
              <div
                key={h.asset}
                {...(href ? { 'data-row': href } : {})}
                onPointerEnter={() => setLit(h.asset)}
                className={cn('flex items-center gap-3 border-b border-foreground/[0.07] px-4 py-3 text-[13px] transition-[background-color,opacity] last:border-b-0 sm:px-5', lit && lit !== h.asset && 'opacity-60')}
              >
                {priced.length > 1 && <span className="h-6 w-[3px] shrink-0 rounded-full" style={{ background: at >= 0 ? shade(at) : 'transparent' }} />}
                <TokenAvatar address={native ? null : h.asset} symbol={sym} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-medium">
                    {native ? (
                      sym
                    ) : (
                      <Link href={`/address/${h.asset}`} data-peek={`address:${h.asset}`} className={INK}>
                        {sym}
                      </Link>
                    )} <VerifiedMark address={h.asset} />
                  </span>
                  <span className="num block truncate text-xs text-muted-foreground">
                    {h.price != null ? (
                      <>
                        {fmtUsd(h.price)} each
                        {h.change != null && <span className={cn('ml-1.5', toneOf(h.change))}>{fmtPct(h.change)}</span>}
                      </>
                    ) : (
                      (tokens.get(h.asset.toLowerCase())?.name ?? 'No price')
                    )}
                  </span>
                </span>
                <span className="num shrink-0 text-right">
                  <span className="block">{fmtNum(h.balance, 6)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {h.usd !== null ? fmtUsd(h.usd) : 'no price'}
                    {total > 0 && h.usd !== null && holdings.length > 1 && ` · ${((h.usd / total) * 100).toFixed(1)}%`}
                  </span>
                </span>
              </div>
            )
          })}
          {total > 0 && unpriced > 0 && <p className="px-4 py-3 text-xs text-muted-foreground sm:px-5">{unpriced === 1 ? 'One of them has' : `${unpriced} of them have`} no dollar price and {unpriced === 1 ? 'is' : 'are'} left out of the total.</p>}
        </div>
      )}
    </Panel>
  )
}
