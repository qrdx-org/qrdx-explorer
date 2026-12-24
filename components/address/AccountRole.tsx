'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { AddressLink, INK, TimeAgo } from '@/components/explorer/common'
import { useTokenMap } from '@/components/explorer/data'
import { Panel, Pill, Row, Table, TD, TH, fmtNum } from '@/components/explorer/ui'
import { Shimmer } from '@/components/motion'
import {
  getBackstopVault,
  getPool,
  getProtocolAddresses,
  getSpotBook,
  getSubaccounts,
  getUserVault,
  holderOwner,
  type BackstopVault,
  type BookSummary,
  type Controlled,
  type PoolDetail,
  type ProtocolKind,
  type Subaccount,
  type UserVaultDetail,
} from '@/lib/qrdx/accounts'
import { assetSymbol, getPerpAccount, getSubaccountTransfers, tradeLink, type IndexedTx, type PerpAccount } from '@/lib/qrdx/indexed'
import type { Authority } from '@/lib/qrdx/qns'
import { cn } from '@/lib/utils'

const date = (t: string | number) => new Date(Number(t) * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
const days = (s: string | number) => `${Math.round(Number(s) / 86400)} days`
const pct = (part: string, whole: string) => (Number(whole) > 0 ? `${((Number(part) / Number(whole)) * 100).toFixed(2)}%` : '—')

/** What a protocol account belongs to, read once: its vault, pool, book or the backstop vault. */
export interface RoleData {
  vault?: UserVaultDetail | null
  backstop?: BackstopVault | null
  pool?: PoolDetail | null
  book?: BookSummary | null
  /** A sub-account's own entry in its master's list (number, name). */
  sub?: Subaccount | null
  /** Where the backstop vault is, for the protocol-shares holder. */
  backstopAddress?: string | null
  /** A sub-account's transfers with its master (filed under the master by the node's index). */
  transfers?: IndexedTx[] | null
}

export function useRoleData(address: string, kind: ProtocolKind | null, authority: Authority | null): RoleData {
  const [data, setData] = useState<RoleData>({})
  const master = authority?.subaccount_of ?? null
  useEffect(() => {
    if (!kind) return
    let live = true
    const set = (d: RoleData) => live && setData((x) => ({ ...x, ...d }))
    if (kind.tag === 'UVLT') getUserVault(address).then((vault) => set({ vault }))
    if (kind.tag === 'HLPV' || kind.tag === 'PROT') getBackstopVault().then((backstop) => set({ backstop }))
    if (kind.tag === 'PROT') getProtocolAddresses().then((p) => set({ backstopAddress: p?.backstop_vault ?? null }))
    if (kind.tag === 'POOL' || kind.tag === 'CLOB')
      holderOwner(address).then((o) => {
        if (o?.poolId) getPool(o.poolId).then((pool) => set({ pool }))
        else if (o?.pair) getSpotBook(o.pair).then((book) => set({ book }))
        else set({ pool: null, book: null })
      })
    return () => {
      live = false
    }
  }, [address, kind])
  useEffect(() => {
    if (!master) return
    let live = true
    getSubaccounts(master).then((list) => live && setData((x) => ({ ...x, sub: list?.find((s) => s.subaccount.toLowerCase() === address.toLowerCase()) ?? null })))
    getSubaccountTransfers(master, address).then(
      (transfers) => live && setData((x) => ({ ...x, transfers })),
      () => live && setData((x) => ({ ...x, transfers: null }))
    )
    return () => {
      live = false
    }
  }, [address, master])
  return data
}

/** The page's title for a protocol account: its vault's name, its pool's pair, or its kind. */
export function roleTitle(kind: ProtocolKind, data: RoleData, sym: (a: string) => string): string {
  if (kind.tag === 'UVLT' && data.vault) return data.vault.managed ? `${data.vault.managed} liquidity vault` : data.vault.name || 'Vault'
  if (kind.tag === 'POOL' && data.pool) return `${sym(data.pool.token0)} / ${sym(data.pool.token1)} pool`
  if (kind.tag === 'CLOB' && data.book) return `${sym(data.book.base)} / ${sym(data.book.quote)} book escrow`
  if (kind.tag === 'SUBA' && data.sub) return data.sub.name || `Sub-account #${data.sub.index}`
  return kind.label
}

const LINE = 'flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-foreground/[0.07] px-4 py-2.5 text-[13px] last:border-b-0 sm:px-5'

function Positions({ positions }: { positions: Record<string, { size: string; entry_price?: string }> }) {
  const rows = Object.entries(positions).filter(([, p]) => Number(p.size) !== 0)
  if (!rows.length) return <Row k="Positions">None open</Row>
  return rows.map(([id, p]) => (
    <div key={id} className={cn(LINE, 'num')}>
      <span className="font-medium">{id}</span>
      <Pill tone={Number(p.size) > 0 ? 'bid' : 'ask'}>{Number(p.size) > 0 ? 'Long' : 'Short'}</Pill>
      <span className="ml-auto">{fmtNum(p.size.replace('-', ''))}</span>
      {p.entry_price && <span className="text-muted-foreground">at {fmtNum(p.entry_price, 4)}</span>}
    </div>
  ))
}

const Waiting = () => (
  <div className="space-y-3 p-5">
    {[90, 70, 80].map((w) => (
      <Shimmer key={w} className="h-4" style={{ width: `${w}%` }} />
    ))}
  </div>
)

/** Where a protocol account is run from. */
const HOME: Partial<Record<ProtocolKind['tag'], { k: string; href: string; label: string }>> = {
  PERP: { k: 'Markets', href: '/trading', label: 'Perpetual markets and vaults' },
  VETO: { k: 'Proposals', href: '/governance', label: 'Governance' },
  BRDG: { k: 'Bridged assets', href: '/bridge', label: 'Bridge' },
  FEES: { k: 'Paid to', href: '/validators', label: 'Validators and their delegators' },
}

/** What this account is: a sub-account and its master, a vault and its leader, a pool, a book escrow, a multisig. */
export function RolePanel({ kind, authority, data, className }: { kind: ProtocolKind | null; authority: Authority | null; data: RoleData; className?: string }) {
  const tokens = useTokenMap()
  const sym = (a: string) => assetSymbol(a, tokens)
  const multisig = authority?.multisig
  if (!kind && !multisig) return null
  const { vault, backstop, pool, book } = data
  const poolLink = pool ? tradeLink(`/pools/${pool.pool_id}`) : null
  const home = kind ? HOME[kind.tag] : undefined

  return (
    <Panel title={kind ? kind.label : `Multisig: any ${multisig!.threshold} of ${multisig!.members.length} keys`} className={className}>
      <p className="border-b px-4 py-3.5 text-[13px] leading-relaxed text-muted-foreground sm:px-5">
        {kind ? kind.about : `A transaction from it needs ${multisig!.threshold} of these ${multisig!.members.length} post-quantum keys to sign.`}
      </p>

      {kind?.tag === 'SUBA' && (
        <>
          <Row k="Master account">{authority?.subaccount_of ? <AddressLink address={authority.subaccount_of} /> : '—'}</Row>
          {data.sub && <Row k="Number">#{data.sub.index}</Row>}
          {data.transfers === undefined ? (
            <Waiting />
          ) : !data.transfers?.length ? (
            <Row k="Transfers with its master">{data.transfers === null ? 'Not available' : 'None yet'}</Row>
          ) : (
            data.transfers.map((t) => {
              const p = (t.detail?.params ?? {}) as Record<string, unknown>
              const inward = p.direction !== 'from_sub'
              return (
                <div key={t.tx_hash} data-row={`/tx/${t.tx_hash}`} className={cn(LINE, 'num')}>
                  <Pill tone={t.status === 'failed' ? 'ask' : inward ? 'bid' : 'muted'}>{t.status === 'failed' ? 'Failed' : inward ? 'In' : 'Out'}</Pill>
                  <span className="font-medium">
                    {fmtNum(String(p.amount ?? ''), 6)} {sym(String(p.asset ?? 'QRDX'))}
                  </span>
                  <span className="text-muted-foreground">{inward ? 'from the master' : 'to the master'}</span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    <TimeAgo timestamp={t.timestamp} />
                  </span>
                </div>
              )
            })
          )}
        </>
      )}

      {kind?.tag === 'UVLT' &&
        (vault === undefined ? (
          <Waiting />
        ) : vault === null ? (
          <Row k="Vault">The node has none at this address</Row>
        ) : (
          <>
            {vault.managed ? (
              <>
                <Row k="Quotes market">{vault.managed}</Row>
                <Row k="Traded by">The protocol, on the market’s book</Row>
                <Row k="Funded by">
                  <AddressLink address={vault.leader} />
                </Row>
              </>
            ) : (
              <>
                <Row k="Leader">
                  <AddressLink address={vault.leader} />
                </Row>
                <Row k="Leader’s share of profit">{fmtNum(Number(vault.profit_share) * 100, 2)}%</Row>
              </>
            )}
            <Row k="Worth">{fmtNum(vault.nav, 2)}</Row>
            <Row k="One share">{vault.share_value ? fmtNum(vault.share_value, 6) : '—'}</Row>
            <Row k="Shares">
              {fmtNum(vault.total_shares, 2)}
              <span className="text-muted-foreground"> · leader {pct(vault.leader_shares, vault.total_shares)}</span>
            </Row>
            <Row k="Depositors">{vault.holders}</Row>
            <Row k="Can be withdrawn now">{fmtNum(vault.withdrawable, 2)}</Row>
            <Row k="Deposits locked for">{days(vault.lockup_seconds)}</Row>
            <Row k="Opened">{date(vault.created)}</Row>
            <Positions positions={vault.positions} />
          </>
        ))}

      {(kind?.tag === 'HLPV' || kind?.tag === 'PROT') &&
        (backstop ? (
          <>
            {kind.tag === 'PROT' && data.backstopAddress && (
              <Row k="Backstop vault">
                <AddressLink address={data.backstopAddress} />
              </Row>
            )}
            <Row k="Worth">{fmtNum(backstop.nav, 2)}</Row>
            <Row k="Collateral">{fmtNum(backstop.collateral, 2)}</Row>
            <Row k="One share">{backstop.share_value ? fmtNum(backstop.share_value, 6) : '—'}</Row>
            <Row k="Shares">
              {fmtNum(backstop.total_shares, 2)}
              <span className="text-muted-foreground"> · protocol {pct(backstop.protocol_shares, backstop.total_shares)}</span>
            </Row>
            <Row k="Depositors">{backstop.depositors}</Row>
            <Row k="Deposits locked for">{days(backstop.lockup_seconds)}</Row>
            {kind.tag === 'HLPV' && <Positions positions={backstop.positions} />}
          </>
        ) : backstop === null ? (
          <Row k="Vault">Not served by this node</Row>
        ) : (
          <Waiting />
        ))}

      {kind?.tag === 'POOL' &&
        (pool ? (
          <>
            <Row k="Pair">
              <TokenLink token={pool.token0} sym={sym} /> / <TokenLink token={pool.token1} sym={sym} />
            </Row>
            <Row k="Fee">{fmtNum(Number(pool.fee_rate) * 100, 4)}%</Row>
            <Row k="Price">
              1 {sym(pool.token0)} = {fmtNum(pool.price, 8)} {sym(pool.token1)}
            </Row>
            <Row k="Active liquidity" hint="The liquidity at today’s price. It is a measure of depth, not an amount of either token.">
              {fmtNum(pool.liquidity, 2)}
            </Row>
            <Row k="Positions">{pool.positions}</Row>
            <Row k="Volume so far">
              {fmtNum(pool.volume[0], 2)} {sym(pool.token0)} · {fmtNum(pool.volume[1], 2)} {sym(pool.token1)}
            </Row>
            <Row k="Opened by">
              <AddressLink address={pool.creator} />
            </Row>
            {pool.paused && (
              <Row k="State">
                <Pill tone="warn">Paused</Pill>
              </Row>
            )}
            <Row k="Pool">{pool.pool_id}</Row>
            {poolLink && (
              <div className="px-4 py-3.5 sm:px-5">
                <a href={poolLink} target="_blank" rel="noopener noreferrer" className={cn(INK, 'inline-flex items-center gap-1 text-[13px]')}>
                  Open it on QRDX Trade <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </>
        ) : pool === null ? (
          <Row k="Pool">Not in the node’s list</Row>
        ) : (
          <Waiting />
        ))}

      {kind?.tag === 'CLOB' &&
        (book ? (
          <>
            <Row k="Book">
              <TokenLink token={book.base} sym={sym} /> / <TokenLink token={book.quote} sym={sym} />
            </Row>
            <Row k="Best bid">{book.best_bid ? fmtNum(book.best_bid, 8) : '—'}</Row>
            <Row k="Best ask">{book.best_ask ? fmtNum(book.best_ask, 8) : '—'}</Row>
            <Row k="Prices with orders">
              {book.bids.length} to buy · {book.asks.length} to sell
            </Row>
          </>
        ) : book === null ? (
          <Row k="Book">Not in the node’s list</Row>
        ) : (
          <Waiting />
        ))}

      {home && (
        <Row k={home.k}>
          <Link href={home.href} className={INK}>
            {home.label}
          </Link>
        </Row>
      )}

      {multisig?.members.map((m, i) => (
        <div key={m} className={LINE}>
          <span className="w-12 shrink-0 text-muted-foreground">Key {i + 1}</span>
          <AddressLink address={m} avatar className="min-w-0" />
        </div>
      ))}
    </Panel>
  )
}

function TokenLink({ token, sym }: { token: string; sym: (a: string) => string }) {
  if (token.toUpperCase() === 'QRDX') return <span>QRDX</span>
  return (
    <Link href={`/address/${token}`} data-peek={`address:${token}`} className={INK}>
      {sym(token)}
    </Link>
  )
}

interface SubRow extends Subaccount {
  perp: PerpAccount | null
}

export const actsForOthers = (c: Controlled | null, a: Authority | null) =>
  !!c && (c.subaccounts.length > 0 || c.vaults_led.length > 0 || c.controls.length > 0 || c.agent_for.length > 0 || c.multisigs.length > 0 || c.guardian_of.length > 0 || (a?.agents.length ?? 0) > 0)

const Sub = ({ children, n }: { children: React.ReactNode; n?: number }) => (
  <p className="border-b bg-foreground/[0.02] px-4 py-2 font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground sm:px-5">
    {children}
    {n != null && <span className="ml-2 text-foreground">{n}</span>}
  </p>
)

/**
 * Who acts for this account (its agents and controllers) and what it acts for: its
 * sub-accounts with their margin, the vaults it leads, the accounts it controls, is an agent
 * or a guardian for, and the multisigs it is a member of.
 */
export function ControlsPanel({ address, controlled, authority, className }: { address: string; controlled: Controlled | null; authority: Authority | null; className?: string }) {
  const [subs, setSubs] = useState<SubRow[] | null>(null)
  const [vaults, setVaults] = useState<(UserVaultDetail | null)[] | null>(null)
  const subCount = controlled?.subaccounts.length ?? 0
  const led = controlled?.vaults_led ?? []

  useEffect(() => {
    if (!subCount) return
    let live = true
    getSubaccounts(address).then(async (list) => {
      const rows = await Promise.all((list ?? []).map(async (s) => ({ ...s, perp: await getPerpAccount(s.subaccount) })))
      if (live) setSubs(rows)
    })
    return () => {
      live = false
    }
  }, [address, subCount])

  const ledKey = led.join(',')
  useEffect(() => {
    if (!ledKey) return
    let live = true
    Promise.all(ledKey.split(',').map((v) => getUserVault(v))).then((r) => live && setVaults(r))
    return () => {
      live = false
    }
  }, [ledKey])

  const agents = authority?.agents ?? []
  const lists: { k: string; items: string[] }[] = [
    { k: 'Controls', items: controlled?.controls ?? [] },
    { k: 'Trading agent for', items: controlled?.agent_for ?? [] },
    { k: 'Holds a key of', items: controlled?.multisigs ?? [] },
    { k: 'Guardian of', items: controlled?.guardian_of ?? [] },
  ].filter((l) => l.items.length > 0)
  if (!subCount && !led.length && !agents.length && !lists.length) return null

  return (
    <Panel title="What it runs" className={className}>
      {subCount > 0 && (
        <>
          <Sub n={subCount}>Sub-accounts</Sub>
          <Table
            head={
              <>
                <th className={TH}>#</th>
                <th className={TH}>Account</th>
                <th className={cn(TH, 'text-right')}>Perps equity</th>
                <th className={cn(TH, 'hidden text-right sm:table-cell')}>Positions</th>
              </>
            }
          >
            {(subs ?? controlled!.subaccounts.map((s, i) => ({ subaccount: s, index: i, name: '', perp: null }))).map((s) => {
              const open = Object.values(s.perp?.positions ?? {}).filter((p) => Number(p.size) !== 0).length
              return (
                <tr key={s.subaccount} data-row={`/address/${s.subaccount}`} className="border-b border-foreground/[0.07] transition-colors">
                  <td className={cn(TD, 'text-muted-foreground')}>{s.index}</td>
                  <td className={cn(TD, 'max-w-[320px]')}>
                    <span className="flex min-w-0 items-center gap-2">
                      {s.name && <span className="shrink-0 font-medium">{s.name}</span>}
                      <AddressLink address={s.subaccount} className="min-w-0" />
                    </span>
                  </td>
                  <td className={cn(TD, 'text-right')}>{subs ? (s.perp && Number(s.perp.equity) !== 0 ? fmtNum(s.perp.equity, 2) : '—') : '…'}</td>
                  <td className={cn(TD, 'hidden text-right sm:table-cell')}>{subs ? open || '—' : '…'}</td>
                </tr>
              )
            })}
          </Table>
        </>
      )}

      {led.length > 0 && (
        <>
          <Sub n={led.length}>Vaults it leads</Sub>
          {led.map((v, i) => {
            const d = vaults?.[i]
            return (
              <div key={v} data-row={`/address/${v}`} className={cn(LINE, 'num')}>
                <span className="font-medium">{d ? (d.managed ? `${d.managed} liquidity vault` : d.name || 'Vault') : '…'}</span>
                <AddressLink address={v} className="min-w-0" />
                {d && (
                  <span className="ml-auto text-muted-foreground">
                    {fmtNum(d.nav, 2)} from {d.holders} depositor{d.holders === 1 ? '' : 's'}
                  </span>
                )}
              </div>
            )
          })}
        </>
      )}

      {agents.length > 0 && (
        <>
          <Sub n={agents.length}>Trading agents it approved</Sub>
          {agents.map((a) => {
            const expired = Number(a.valid_until) > 0 && Number(a.valid_until) * 1000 < Date.now()
            return (
              <div key={a.agent} className={cn(LINE, 'num')}>
                {a.name && <span className="font-medium">{a.name}</span>}
                <AddressLink address={a.agent} className="min-w-0" />
                <span className={cn('ml-auto text-xs', expired ? 'text-ask' : 'text-muted-foreground')}>
                  {Number(a.valid_until) > 0 ? `${expired ? 'expired' : 'until'} ${date(a.valid_until)}` : 'until taken back'}
                  {a.max_notional_per_day ? ` · up to ${fmtNum(a.max_notional_per_day, 0)} a day` : ''}
                </span>
              </div>
            )
          })}
        </>
      )}

      {lists.map((l) => (
        <div key={l.k} className="flex items-start justify-between gap-4 border-b border-foreground/[0.07] px-4 py-2.5 text-[13px] last:border-b-0 sm:px-5">
          <span className="shrink-0 text-muted-foreground">{l.k}</span>
          <span className="flex min-w-0 flex-col items-end gap-1">
            {l.items.map((a) => (
              <AddressLink key={a} address={a} />
            ))}
          </span>
        </div>
      ))}
    </Panel>
  )
}
