'use client'

import { useEffect, useState } from 'react'
import { AddressLink } from '@/components/explorer/common'
import { Meter, Panel, fmtNum } from '@/components/explorer/ui'
import { Nothing, Shimmer } from '@/components/motion'
import { accountId } from '@/lib/qrdx/account-id'
import { getProtocolAddresses, isAccountAddress, protocolKind } from '@/lib/qrdx/accounts'
import { getTokenBalance, type MarketTrade, type NativeToken, type SpotPool } from '@/lib/qrdx/indexed'

const MOST = 40

/**
 * Who holds a token, as far as can be told. The node keeps no list of holders, so this asks for the
 * balances of the accounts that can be named: its issuer, the pools and books it trades on, and
 * whoever traded it lately. What they do not cover is shown as such.
 */
export function TokenHolders({ token, pools, trades }: { token: NativeToken; pools: SpotPool[] | null; trades: MarketTrade[] | null }) {
  const [rows, setRows] = useState<{ address: string; balance: number }[] | null>(null)
  const addr = token.token_address.toLowerCase()
  const ready = pools !== null && trades !== null
  useEffect(() => {
    if (!ready) return
    let live = true
    void (async () => {
      const protocol = await getProtocolAddresses().catch(() => null)
      const asked = [
        token.creator,
        token.mint_authority,
        token.freeze_authority,
        ...pools.map((p) => p.holder_address),
        ...(protocol?.order_books ?? []).filter((b) => b.pair.toLowerCase().includes(addr)).map((b) => b.escrow),
        protocol?.perps_holder,
        ...trades.flatMap((t) => [t.maker, t.taker]),
      ].filter((a): a is string => isAccountAddress(a))
      const list = [...new Map(asked.map((a) => [accountId(a), a])).values()].slice(0, MOST)
      const out: { address: string; balance: number }[] = []
      let next = 0
      await Promise.all(
        Array.from({ length: 6 }, async () => {
          while (next < list.length) {
            const address = list[next++]
            const balance = Number(await getTokenBalance(addr, address).catch(() => '0'))
            if (balance > 0) out.push({ address, balance })
          }
        })
      )
      if (live) setRows(out.sort((a, b) => b.balance - a.balance))
    })()
    return () => {
      live = false
    }
    // Once per token: the trades keep coming, and each reading costs forty calls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addr, ready])

  const supply = Number(token.total_supply)
  const known = (rows ?? []).reduce((s, r) => s + r.balance, 0)
  const rest = Math.max(0, supply - known)
  return (
    <Panel title="Accounts known to hold it" right={rows ? `${supply ? ((known / supply) * 100).toFixed(1) : 0}% of all ${token.symbol}` : undefined}>
      {!rows ? (
        <div className="space-y-5 p-5">
          {[100, 86, 72, 90].map((w) => (
            <Shimmer key={w} className="h-6" style={{ width: `${w}%` }} />
          ))}
        </div>
      ) : !rows.length ? (
        <Nothing title="None found">None of the accounts that made or traded it lately still holds any.</Nothing>
      ) : (
        <>
          {[...rows, ...(rest / supply > 0.0005 ? [{ address: '', balance: rest }] : [])].map((r) => (
            <div key={r.address || 'rest'} {...(r.address ? { 'data-row': `/address/${r.address}` } : {})} className="border-b border-foreground/[0.07] px-4 py-3 text-[13px] transition-colors sm:px-5">
              <div className="flex items-center justify-between gap-4">
                <span className="flex min-w-0 items-center gap-2">
                  {r.address ? <AddressLink address={r.address} avatar /> : <span className="text-muted-foreground">Everyone else</span>}
                  {r.address && protocolKind(r.address) && <span className="hidden text-xs text-muted-foreground sm:inline">{protocolKind(r.address)!.label}</span>}
                </span>
                <span className="num shrink-0 text-right">
                  {fmtNum(r.balance, 2)}
                  <span className="ml-3 inline-block w-14 text-muted-foreground">{supply ? `${((r.balance / supply) * 100).toFixed(r.balance / supply < 0.01 ? 2 : 1)}%` : ''}</span>
                </span>
              </div>
              <Meter value={supply ? r.balance / supply : 0} tone={r.address ? 'bg-foreground' : 'bg-foreground/30'} className="mt-2.5" />
            </div>
          ))}
          <p className="px-4 py-3.5 text-xs leading-relaxed text-muted-foreground sm:px-5">The node keeps no list of a token’s holders. These are its issuer, the pools and order books it trades on, and accounts that traded it lately, each asked for its balance.</p>
        </>
      )}
    </Panel>
  )
}
