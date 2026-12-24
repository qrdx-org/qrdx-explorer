'use client'

import Link from 'next/link'
import { ChevronRight, CircleDashed } from 'lucide-react'
import { Asset } from '@/components/explorer/Story'
import { CopyButton } from '@/components/explorer/common'
import { useUsdPrices, usdOf } from '@/components/explorer/data'
import { fmtNum, fmtUsd } from '@/components/explorer/ui'
import { ProfileAvatar } from '@/components/profile/ProfileBits'
import { formatAddress } from '@/lib/format'
import { usePrivateName } from '@/lib/kept'
import { getKnownAddress } from '@/lib/known-addresses'
import { useProfile } from '@/lib/profiles/client'
import { protocolKind } from '@/lib/qrdx/accounts'
import type { Flow, Leg, Party } from '@/lib/flow'
import { cn } from '@/lib/utils'

/** What moved, drawn: the sender, the other side, and between them what went each way. */
export function FlowDiagram({ flow, failed }: { flow: Flow; failed: boolean }) {
  const assets = [...flow.out, ...flow.back].map((l) => l.asset).filter((a): a is string => !!a && (a.startsWith('0x') || a === 'QRDX'))
  const prices = useUsdPrices(assets)
  const worth = (l: Leg) => {
    const usd = l.asset && usdOf(prices, l.asset)
    return usd ? Number(l.amount) * Number(usd.price) : null
  }
  const priced = !failed && [...flow.out, ...flow.back].some((l) => worth(l) != null)
  return (
    <div className="px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col items-stretch sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(11rem,1.25fr)_minmax(0,1fr)] sm:items-center">
        <Node party={flow.from} />
        <div className="flex min-h-24 justify-center gap-8 py-1 sm:min-h-0 sm:flex-col sm:gap-5 sm:px-3 sm:py-0">
          {flow.out.length > 0 && <Lane legs={flow.out} worth={worth} still={failed} />}
          {flow.back.length > 0 && <Lane legs={flow.back} worth={worth} back />}
        </div>
        <Node party={flow.to} />
      </div>
      {(failed || priced || flow.route) && (
        <p className="mt-5 text-center text-xs text-muted-foreground">
          {failed ? (
            'It failed, so nothing moved.'
          ) : (
            <>
              {flow.route && (
                <span className="mr-2 inline-flex items-center gap-1">
                  By way of{' '}
                  {flow.route.map((a, i) => (
                    <span key={i} className="inline-flex items-center gap-1">
                      {i > 0 && <ChevronRight className="h-3 w-3" />}
                      <Asset id={a} />
                    </span>
                  ))}
                  .
                </span>
              )}
              {priced && 'Dollar values are at today’s price, not the price then.'}
            </>
          )}
        </p>
      )}
    </div>
  )
}

function Lane({ legs, worth, back = false, still = false }: { legs: Leg[]; worth: (l: Leg) => number | null; back?: boolean; still?: boolean }) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3 sm:flex-col sm:gap-1.5', back && 'sm:flex-col-reverse', still && 'text-muted-foreground')}>
      <div className={cn('min-w-0 sm:text-center', still && 'line-through decoration-ask/70')}>
        {legs.map((l, i) => {
          const usd = still ? null : worth(l)
          return (
            <p key={i} className="num truncate text-[15px] font-medium leading-tight tracking-tight">
              {fmtNum(l.amount, 6)} <Asset id={l.asset} />
              {usd != null && <span className="block text-xs font-normal leading-5 text-muted-foreground sm:ml-1.5 sm:inline sm:leading-tight">{fmtUsd(usd)}</span>}
            </p>
          )
        })}
      </div>
      {/* The line: across on a wide screen, down on a phone; its dashes travel the way the value went. */}
      <span aria-hidden className={cn('relative order-first block h-full min-h-20 w-3 sm:order-none sm:h-3 sm:min-h-0 sm:w-full', still ? 'text-foreground/25' : 'text-foreground')}>
        <svg className="absolute inset-0 hidden h-full w-full sm:block">
          <line x1={back ? '100%' : 0} x2={back ? 7 : '100%'} y1="6" y2="6" stroke="currentColor" strokeWidth="1.8" className={still ? undefined : 'flow-line'} strokeDasharray={still ? '2 7' : undefined} />
        </svg>
        <svg className="absolute inset-0 h-full w-full sm:hidden">
          <line y1={back ? '100%' : 0} y2={back ? 7 : '100%'} x1="6" x2="6" stroke="currentColor" strokeWidth="1.8" className={still ? undefined : 'flow-line'} strokeDasharray={still ? '2 7' : undefined} />
        </svg>
        <ChevronRight className={cn('absolute h-3.5 w-3.5 bg-card', back ? '-top-1 left-[-1px] -rotate-90 sm:left-0 sm:top-[-1px] sm:rotate-180' : '-bottom-1 left-[-1px] rotate-90 sm:bottom-auto sm:left-auto sm:right-0 sm:top-[-1px] sm:rotate-0')} strokeWidth={2.4} />
      </span>
    </div>
  )
}

function Node({ party }: { party: Party }) {
  const address = 'address' in party ? party.address : null
  const profile = useProfile('account', address)
  const mine = usePrivateName(address)
  const known = address ? getKnownAddress(address) : null
  const name = mine ?? known?.name ?? profile?.profile.name ?? ('label' in party ? party.label : protocolKind(party.address)?.label)
  const body = (
    <>
      {address ? (
        <ProfileAvatar address={address} profile={known ? null : profile} size={36} fallbackImage={known?.image} />
      ) : (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-foreground/[0.07] text-muted-foreground">
          <CircleDashed className="h-4 w-4" />
        </span>
      )}
      <span className="min-w-0">
        <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{party.role}</span>
        <span className={cn('mt-0.5 block truncate text-[13.5px] leading-tight', name ? 'font-medium tracking-tight' : 'font-mono')}>{name ?? formatAddress(address, 8, 6)}</span>
        {name && address && <span className="block truncate font-mono text-[11px] text-muted-foreground">{formatAddress(address, 8, 6)}</span>}
      </span>
    </>
  )
  return address ? (
    <div className="relative min-w-0">
      <Link href={`/address/${address}`} data-peek={`address:${address}`} className="press flex items-center gap-3 rounded-xl border bg-background/50 p-3 pr-9 hover:border-foreground/35">
        {body}
      </Link>
      <CopyButton value={address} label="Copy address" className="absolute right-2.5 top-1/2 -translate-y-1/2" />
    </div>
  ) : (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-dashed p-3">{body}</div>
  )
}
