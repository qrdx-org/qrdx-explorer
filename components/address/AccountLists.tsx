'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import AddressAvatar from '@/components/AddressAvatar'
import { useActivity, reachOf } from '@/components/explorer/activity'
import { useBalances } from '@/components/explorer/balances'
import { AddressLink, ErrorState, StarButton, TimeAgo } from '@/components/explorer/common'
import { useTokenMap, useUsdPrices, usdOf } from '@/components/explorer/data'
import { Meter, Table, TD, TH, fmtCompact, fmtNum } from '@/components/explorer/ui'
import { Nothing, Shimmer } from '@/components/motion'
import { getAllKnownAddresses } from '@/lib/known-addresses'
import { accountId } from '@/lib/qrdx/account-id'
import { getProtocolAddresses, protocolKind } from '@/lib/qrdx/accounts'
import type { TopAddress } from '@/lib/qrdx'
import { assetSymbol, getPools, isOracleVote } from '@/lib/qrdx/indexed'
import { getUserVaults } from '@/lib/qrdx/trading'
import { cn } from '@/lib/utils'

export interface AccountRow {
  address: string
  /** Shown instead of the address's own name. */
  name?: string
  note?: ReactNode
  /** When it was last seen, and in how many transactions. */
  seen?: { at: number; n: number }
}

/** Accounts with what each is and what it holds, each bar against the largest here. */
function AccountTable({ rows, balances, seen = false }: { rows: AccountRow[]; balances: Record<string, string | null | undefined>; seen?: boolean }) {
  const prices = useUsdPrices(['QRDX'])
  const price = Number(usdOf(prices, 'QRDX')?.price ?? 0)
  const most = Math.max(1e-18, ...rows.map((r) => Number(balances[r.address] ?? 0)))
  return (
    <Table
      head={
        <>
          <th className={TH}>Account</th>
          {seen && <th className={cn(TH, 'hidden text-right sm:table-cell')}>Transactions</th>}
          {seen && <th className={cn(TH, 'hidden text-right md:table-cell')}>Last one</th>}
          <th className={cn(TH, 'text-right')}>QRDX</th>
          <th className={cn(TH, 'w-10')}>
            <span className="sr-only">Star</span>
          </th>
        </>
      }
    >
      {rows.map((r) => {
        const b = balances[r.address]
        return (
          <tr key={r.address} data-row={`/address/${r.address}`} className="group border-b border-foreground/[0.07] transition-colors last:border-b-0">
            <td className={cn(TD, 'max-w-0 py-3')}>
              {r.name ? (
                <span className="flex min-w-0 items-center gap-3">
                  <AddressAvatar address={r.address} size={28} className="rounded-[22%]" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.name}</span>
                    <span className="mt-0.5 flex min-w-0 items-baseline gap-2 text-xs text-muted-foreground">
                      <AddressLink address={r.address} className="shrink-0" />
                      {r.note && <span className="hidden truncate sm:block">{r.note}</span>}
                    </span>
                  </span>
                </span>
              ) : (
                <span className="flex min-w-0 items-center gap-3">
                  <AddressLink address={r.address} avatar />
                  {r.note && <span className="hidden truncate text-xs text-muted-foreground sm:block">{r.note}</span>}
                </span>
              )}
            </td>
            {seen && <td className={cn(TD, 'hidden text-right sm:table-cell')}>{r.seen?.n.toLocaleString('en-US')}</td>}
            {seen && (
              <td className={cn(TD, 'hidden whitespace-nowrap text-right text-muted-foreground md:table-cell')}>
                <TimeAgo timestamp={r.seen?.at} />
              </td>
            )}
            <td className={cn(TD, 'w-[38%] text-right sm:w-56')}>
              {b === undefined ? (
                <Shimmer className="ml-auto h-4 w-24" />
              ) : b === null ? (
                <span className="text-muted-foreground">not read</span>
              ) : (
                <>
                  <span className="font-medium">{Number(b) > 0 && Number(b) < 0.0001 ? 'under 0.0001' : fmtNum(b, Number(b) >= 1000 ? 2 : 4)}</span>
                  {price > 0 && Number(b) * price >= 0.01 && <span className="ml-2 text-xs text-muted-foreground">{fmtCompact(Number(b) * price, '$')}</span>}
                  <Meter value={Number(b) / most} className="mt-1.5" />
                </>
              )}
            </td>
            <td className={cn(TD, 'pl-0')}>
              <StarButton kind="address" id={r.address} label={r.name} compact />
            </td>
          </tr>
        )
      })}
    </Table>
  )
}

const matches = (r: AccountRow, q: string) => !q || r.address.toLowerCase().includes(q) || !!r.name?.toLowerCase().includes(q)
const Loading = () => (
  <div className="space-y-5 p-5">
    {[100, 92, 96, 88, 94].map((w) => (
      <Shimmer key={w} className="h-7" style={{ width: `${w}%` }} />
    ))}
  </div>
)

/** Who sent or received lately, busiest first. */
export function ActiveAccounts({ q }: { q: string }) {
  const { txs, since } = useActivity()
  const rows = useMemo(() => {
    const m = new Map<string, AccountRow & { seen: { at: number; n: number } }>()
    for (const t of txs) {
      if (isOracleVote(t) || !t.sender) continue
      const id = accountId(t.sender)
      const r = m.get(id)
      if (r) r.seen.n++
      else m.set(id, { address: t.sender, seen: { at: t.timestamp, n: 1 } })
    }
    return [...m.values()].sort((a, b) => b.seen.n - a.seen.n)
  }, [txs])
  const shown = rows.filter((r) => matches(r, q)).slice(0, 50)
  const balances = useBalances(shown.map((r) => r.address))
  if (!txs.length) return <Loading />
  if (!shown.length) return <Nothing title={q ? 'None like that' : 'No one lately'}>{q ? `Among the ${rows.length} accounts that sent something in the last ${reachOf({ since })}. The search in the header finds any account by its address.` : 'Only the validators have been at work.'}</Nothing>
  return (
    <>
      <AccountTable rows={shown} balances={balances} seen />
      <p className="border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">
        {rows.length.toLocaleString('en-US')} account{rows.length === 1 ? '' : 's'} sent something in the last {reachOf({ since })}.
      </p>
    </>
  )
}

/** The wallets every QRDX chain starts with. */
export function KnownAccounts({ q }: { q: string }) {
  const all = useMemo(() => Object.entries(getAllKnownAddresses()).map(([address, k]): AccountRow => ({ address, name: k.name, note: k.description })), [])
  const balances = useBalances(all.map((r) => r.address))
  const shown = all.filter((r) => matches(r, q)).sort((a, b) => Number(balances[b.address] ?? 0) - Number(balances[a.address] ?? 0))
  return shown.length ? <AccountTable rows={shown} balances={balances} /> : <Nothing title="None like that" />
}

/**
 * The addresses the protocol holds funds at (exchange_getProtocolAddresses): the perps
 * clearinghouse, the backstop vault, every pool's reserves, every book's escrow, every vault,
 * the escrows and authorities. None has a key; each page says what it holds.
 */
export function ProtocolAccounts({ q }: { q: string }) {
  const tokens = useTokenMap()
  const [raw, setRaw] = useState<Awaited<ReturnType<typeof read>> | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    read().then(
      (r) => live && (r ? setRaw(r) : setError('This node does not list the accounts its protocol keeps.')),
      (e) => live && setError(e instanceof Error ? e.message : String(e))
    )
    return () => {
      live = false
    }
  }, [])
  const rows = useMemo(() => {
    if (!raw) return []
    const { p, pools, vaults } = raw
    const sym = (a: string) => assetSymbol(a, tokens)
    const pool = (id: string) => pools.find((x) => x.pool_id === id)
    const list: AccountRow[] = [
      ...p.pools.map((x) => ({ address: x.holder, name: pool(x.pool_id) ? `${sym(pool(x.pool_id)!.token0)} / ${sym(pool(x.pool_id)!.token1)} pool` : `Pool ${x.pool_id}` })),
      ...p.order_books.map((b) => ({ address: b.escrow, name: `${b.pair.split(':').map(sym).join(' / ')} order book` })),
      ...(vaults ?? []).map((v) => ({ address: v.vault, name: v.managed ? `${v.managed} liquidity vault` : v.name || 'Unnamed vault' })),
      { address: p.perps_holder },
      { address: p.backstop_vault },
      { address: p.protocol_vault_shares },
      ...(p.staker_fees ? [{ address: p.staker_fees }] : []),
      { address: p.veto_escrow },
      { address: p.bridge_mint_authority },
      ...(p.qns_mint_authority ? [{ address: p.qns_mint_authority }] : []),
    ]
    return list.map((r) => ({ ...r, name: r.name ?? protocolKind(r.address)?.label, note: protocolKind(r.address)?.about }))
  }, [raw, tokens])
  const balances = useBalances(rows.map((r) => r.address))
  if (error)
    return (
      <div className="p-4">
        <ErrorState title="Not available" error={error} />
      </div>
    )
  if (!raw) return <Loading />
  const shown = rows.filter((r) => matches(r, q)).sort((a, b) => Number(balances[b.address] ?? 0) - Number(balances[a.address] ?? 0))
  return shown.length ? <AccountTable rows={shown} balances={balances} /> : <Nothing title="None like that" />
}

async function read() {
  const [p, pools, vaults] = await Promise.all([getProtocolAddresses(), getPools().catch(() => []), getUserVaults()])
  return p ? { p, pools, vaults } : null
}

/** The node's own ranking, where it keeps one. It counts unspent outputs only, not account balances. */
export function LargestAccounts({ q, rich }: { q: string; rich: TopAddress[] }) {
  const shown = rich.map((r): AccountRow => ({ address: r.address })).filter((r) => matches(r, q))
  const balances = useMemo(() => Object.fromEntries(rich.map((r) => [r.address, r.balance])), [rich])
  return shown.length ? <AccountTable rows={shown} balances={balances} /> : <Nothing title="None like that" />
}
