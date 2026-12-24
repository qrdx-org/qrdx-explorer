'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { mineOf } from '@/components/explorer/HistoryTable'
import { useRecentIndex, useTokenMap, useUsdPrices, usdOf } from '@/components/explorer/data'
import { getAddress, type AddressSummary } from '@/lib/qrdx'
import { getControlled, protocolKind, type Controlled } from '@/lib/qrdx/accounts'
import { getAddressHistory, getLpPositions, getPerpAccount, getSpotOrders, getTokenBalance, type IndexedTx, type LpPosition, type PerpAccount, type SpotOrder } from '@/lib/qrdx/indexed'
import { getNftsOf, type Nft } from '@/lib/qrdx/nfts'
import { getAuthority, namesOf, primaryName, type Authority } from '@/lib/qrdx/qns'
import { useRoleData } from './AccountRole'

async function mapLimit<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++
        out[k] = await fn(items[k])
      }
    })
  )
  return out
}

const key = (t: IndexedTx) => `${t.block_height}:${t.position}:${t.tx_hash}`
const older = (a: IndexedTx, b: IndexedTx) => b.block_height - a.block_height || b.position - a.position

export interface Holding {
  /** "QRDX" or a token's address. */
  asset: string
  balance: string
  price: number | null
  usd: number | null
  change: number | null
}

/**
 * Everything an account page shows, read from the node and read again when the chain's feed shows the
 * account in a new transaction.
 */
export function useAccount(address: string) {
  const tokens = useTokenMap()
  const [summary, setSummary] = useState<AddressSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [balances, setBalances] = useState<{ token: string; balance: string }[] | null>(null)
  const [rows, setRows] = useState<{ txs: IndexedTx[]; complete: boolean } | null>(null)
  const [perp, setPerp] = useState<PerpAccount | null>(null)
  const [orders, setOrders] = useState<SpotOrder[] | null>(null)
  const [lp, setLp] = useState<LpPosition[] | null>(null)
  const [nfts, setNfts] = useState<Nft[] | null>(null)
  // Names and control: null on a node that predates them.
  const [primary, setPrimary] = useState<string | null>(null)
  const [names, setNames] = useState<string[] | null>(null)
  const [authority, setAuthority] = useState<Authority | null>(null)
  const [controlled, setControlled] = useState<Controlled | null>(null)
  const kind = useMemo(() => protocolKind(address), [address])
  const role = useRoleData(address, kind, authority)

  // What of its own the feed has shown since the page opened.
  const recent = useRecentIndex()
  const [fresh, setFresh] = useState<IndexedTx[]>([])
  const newest = rows?.txs[0]
  useEffect(() => {
    if (!recent || !rows) return
    const mine = mineOf(recent.txs, address).filter((t) => !newest || older(t, newest) < 0)
    if (mine.length) setFresh((f) => (mine.every((t) => f.some((x) => key(x) === key(t))) ? f : [...new Map([...mine, ...f].map((t) => [key(t), t])).values()].sort(older)))
  }, [recent, rows, address, newest])
  const turn = fresh.length ? key(fresh[0]) : ''

  useEffect(() => {
    let live = true
    const got = <T,>(set: (v: T) => void) => (v: T) => void (live && set(v))
    getAddress(address).then(got(setSummary), (e) => live && setError(e instanceof Error ? e.message : 'The address could not be read'))
    void getPerpAccount(address).then(got(setPerp))
    void getSpotOrders(address).then(got(setOrders))
    void getLpPositions(address).then(got(setLp))
    getNftsOf(address).then(got(setNfts), () => live && setNfts((n) => n ?? []))
    return () => {
      live = false
    }
  }, [address, turn])

  useEffect(() => {
    let live = true
    const got = <T,>(set: (v: T) => void) => (v: T) => void (live && set(v))
    getAddressHistory(address, { limit: 500 }).then(
      (p) => live && setRows({ txs: p.transactions, complete: !p.next_cursor }),
      () => live && setRows({ txs: [], complete: false })
    )
    void primaryName(address).then(got(setPrimary))
    void namesOf(address).then(got(setNames))
    void getAuthority(address).then(got(setAuthority))
    void getControlled(address).then(got(setControlled))
    return () => {
      live = false
    }
  }, [address])

  useEffect(() => {
    if (!tokens.size) return
    let live = true
    void mapLimit([...tokens.keys()], 6, async (token) => ({ token, balance: await getTokenBalance(token, address).catch(() => '0') })).then((r) => live && setBalances(r.filter((b) => Number(b.balance) > 0)))
    return () => {
      live = false
    }
  }, [tokens, address, turn])

  const prices = useUsdPrices(['QRDX', ...(balances ?? []).map((b) => b.token)])
  const holdings = useMemo(
    () =>
      [...(summary && Number(summary.balance) > 0 ? [{ asset: 'QRDX', balance: summary.balance }] : []), ...(balances ?? []).map((b) => ({ asset: b.token, balance: b.balance }))]
        .map((h): Holding => {
          const p = usdOf(prices, h.asset)
          const price = p ? Number(p.price) : null
          return { ...h, price, usd: price != null ? Number(h.balance) * price : null, change: p?.change24h != null ? Number(p.change24h) : null }
        })
        .sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1)),
    [summary, balances, prices]
  )

  // A sub-account's transfers with its master are filed under the master: count them here too.
  const transfers = role.transfers
  const history = useMemo(() => (rows ? [...new Map([...fresh, ...rows.txs, ...(transfers ?? [])].map((t) => [key(t), t])).values()].sort(older) : null), [rows, fresh, transfers])

  const load = useCallback(
    async (q: { limit: number; cursor: string | null; kinds: string | null }) => {
      const page = await getAddressHistory(address, q)
      if (q.cursor || !transfers?.length || (q.kinds && !q.kinds.split(',').includes('exchange'))) return page
      return { ...page, transactions: [...page.transactions, ...transfers].sort(older) }
    },
    [address, transfers]
  )

  return {
    tokens,
    summary,
    error,
    holdings,
    /** Whether every balance has been read. */
    counted: !!summary && balances !== null,
    qrdxUsd: usdOf(prices, 'QRDX'),
    history,
    complete: rows?.complete ?? false,
    fresh: fresh.length > 0,
    load,
    perp,
    positions: Object.entries(perp?.positions ?? {}).filter(([, p]) => Number(p.size) !== 0),
    orders,
    lp,
    nfts,
    primary,
    names,
    authority,
    controlled,
    kind,
    role,
  }
}

export type Account = ReturnType<typeof useAccount>
