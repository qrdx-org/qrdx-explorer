'use client'

import { useEffect, useMemo, useState } from 'react'
import type { TrendPoint } from '@/components/charts/Trend'
import { inv, n18 } from '@/lib/math/decimal'
import { getActiveNetwork } from '@/lib/qrdx'
import { getCandles, tradeLink, type NativeToken, type Ticker, type UsdPrice } from '@/lib/qrdx/indexed'
import { impersonates, verifiedToken } from '@/lib/verified-tokens'
import { useSpotMarkets, useTokenMap, useUsdPrices, usdOf } from './data'

export interface TokenRow {
  token: NativeToken
  /** Its busiest market, and that market's other side. */
  market: Ticker | null
  isBase: boolean
  other: string | null
  /** In the other asset. */
  last: string | null
  usd: UsdPrice | null
  /** Per cent over 24 hours, in the unit its price is shown in: dollars when `usd` is known, else `other`. */
  change: number | null
  /** Where it opens: its page here; native QRDX has none, so its market on trade.qrdx.org. */
  href: string
  trades: number
  /** 24 h, in the token itself. */
  volume: number
  /** 24 h in dollars: what was paid where the other side is a dollar, else at today's price. Null with neither. */
  paid: number | null
  cap: number | null
  verified: boolean
  copy: boolean
}

const isDollar = (a: string | null) => /^USD/.test(verifiedToken(a)?.symbol ?? '')

/** A day's volume in dollars, for a market with a verified dollar on one side: the dollars that changed hands, whatever the price did meanwhile. */
export const dollarsPaid = (m: Ticker): number | null => (isDollar(m.quote) ? Number(m.quote_volume_24h) : isDollar(m.base) ? Number(m.volume_24h) : null)

const NATIVE: NativeToken = { token_address: 'QRDX', name: 'The chain’s own coin', symbol: 'QRDX', decimals: 18, total_supply: '0', max_supply: null, mint_authority: null, freeze_authority: null, creator: '', created_height: 0 }

/** Every native token with its busiest market: price, change, volume and value. `native` puts QRDX itself first. */
export function useTokenRows({ native = false } = {}): { rows: TokenRow[]; ready: boolean } {
  const tokens = useTokenMap()
  const markets = useSpotMarkets()
  const list = useMemo(() => [...(native ? [NATIVE] : []), ...tokens.values()], [tokens, native])
  const prices = useUsdPrices(list.map((t) => t.token_address))
  const rows = useMemo(
    () =>
      list.map((token): TokenRow => {
        const a = token.token_address.toLowerCase()
        const mine = (markets ?? []).filter((m) => m.base.toLowerCase() === a || m.quote.toLowerCase() === a).sort((x, y) => y.trades_24h - x.trades_24h)
        const m = mine[0] ?? null
        const isBase = !m || m.base.toLowerCase() === a
        const side = (x: string | null | undefined) => (x ? (isBase ? n18(x) : inv(n18(x))) : null)
        const last = m ? side(m.last_price ?? m.amm_price) : null
        const open = m ? side(m.open_24h) : null
        const usd = usdOf(prices, token.token_address)
        const other = m ? (isBase ? m.quote : m.base) : null
        const moved = last && open && Number(open) > 0 ? (Number(last) / Number(open) - 1) * 100 : null
        // A move against another asset is not a move in dollars, unless that asset is a verified dollar.
        const dollars = isDollar(other)
        return {
          token,
          market: m,
          isBase,
          other,
          last,
          usd,
          change: usd?.change24h != null ? Number(usd.change24h) : !usd || dollars ? moved : null,
          href: a === 'qrdx' ? (tradeLink(m ? '/trade/qrdx/usdc' : '/') ?? '/trading') : `/address/${token.token_address}`,
          trades: mine.reduce((s, x) => s + x.trades_24h, 0),
          volume: mine.reduce((s, x) => s + Number(x.base.toLowerCase() === a ? x.volume_24h : x.quote_volume_24h), 0),
          paid: mine.length && (usd || mine.some((x) => dollarsPaid(x) !== null)) ? mine.reduce((s, x) => s + (dollarsPaid(x) ?? Number(x.base.toLowerCase() === a ? x.volume_24h : x.quote_volume_24h) * Number(usd?.price ?? 0)), 0) : null,
          cap: usd && a !== 'qrdx' ? Number(usd.price) * Number(token.total_supply) : null,
          verified: a === 'qrdx' || !!verifiedToken(token.token_address),
          copy: a !== 'qrdx' && !!impersonates(token),
        }
      }),
    [list, markets, prices]
  )
  return { rows, ready: tokens.size > 0 && markets !== null }
}

/** Verified first: a copy with the same symbol must never sit above the real one. Then the busiest. */
export const byStanding = (a: TokenRow, b: TokenRow) => Number(b.token.token_address === 'QRDX') - Number(a.token.token_address === 'QRDX') || Number(b.verified) - Number(a.verified) || b.trades - a.trades || b.volume - a.volume || b.token.created_height - a.token.created_height

const lines = new Map<string, { at: number; read: Promise<TrendPoint[]> }>()

/** A market's closing prices, seen from one of its sides; asked once a minute at most. */
export function useLine(market: Ticker | null, isBase: boolean, interval = '1h', limit = 24): TrendPoint[] | null {
  const key = market ? `${getActiveNetwork().nodeApiUrl}|${market.market}|${interval}|${limit}` : null
  const [line, setLine] = useState<TrendPoint[] | null>(null)
  useEffect(() => {
    if (!key || !market) return setLine(null)
    let live = true
    const load = () => {
      let got = lines.get(key)
      if (!got || Date.now() - got.at > 55_000) {
        got = { at: Date.now(), read: getCandles(market.market, interval, limit).then((c) => c.map((x) => ({ t: x.time, v: Number(n18(x.close)) }))) }
        lines.set(key, got)
        got.read.catch(() => lines.delete(key))
      }
      got.read.then((l) => live && setLine(l)).catch(() => live && setLine((p) => p ?? []))
    }
    load()
    const t = setInterval(load, 60_000)
    return () => {
      live = false
      clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return useMemo(() => (line && !isBase ? line.filter((p) => p.v > 0).map((p) => ({ t: p.t, v: 1 / p.v })) : line), [line, isBase])
}
