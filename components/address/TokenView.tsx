'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { PriceChart } from '@/components/charts/PriceChart'
import { AddressLink, BlockLink, CopyButton, INK, StarButton, TimeAgo } from '@/components/explorer/common'
import { useSpotMarkets, useTokenMap, useUsdPrices, usdOf } from '@/components/explorer/data'
import { dollarsPaid } from '@/components/explorer/token-rows'
import { ShareAddress } from '@/components/explorer/Share'
import { useTab } from '@/components/explorer/useTab'
import { useTitle } from '@/components/explorer/useTitle'
import { Panel, Pill, Row, Table, TD, TH, fmtCompact, fmtNum, fmtPct, fmtUsd, toneOf } from '@/components/explorer/ui'
import { LineTabs, Nothing, PageHeader, PillButton, Shimmer, Stats, WRAP } from '@/components/motion'
import { marketView, TradesPanel, useTrades } from '@/components/markets/trades'
import { ClaimedPill, ImpersonationPill, ProfileLinks, TokenImage, VerifiedMark } from '@/components/profile/ProfileBits'
import { ProfileButton } from '@/components/profile/ProfileButton'
import { remember } from '@/lib/kept'
import { inv, n18 } from '@/lib/math/decimal'
import { useProfile } from '@/lib/profiles/client'
import { assetSymbol, getPools, isNativeAsset, tradeLink, type MarketTrade, type NativeToken, type SpotPool } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'
import { impersonates } from '@/lib/verified-tokens'
import { TokenHolders } from './TokenHolders'

const TABS = ['overview', 'markets', 'holders'] as const
const NONE: MarketTrade[] = []
const sentence = (s: string) => (s.charAt(0).toUpperCase() + s.slice(1)).replace(/_/g, ' ')

/** A native token: its price and trades as they happen, what its issuer can still do, where it trades and who holds it. */
export function TokenView({ token }: { token: NativeToken }) {
  const addr = token.token_address.toLowerCase()
  const profile = useProfile('token', addr)
  const claimed = profile?.profile ?? null
  const tokens = useTokenMap()
  const all = useSpotMarkets()
  const [pools, setPools] = useState<SpotPool[] | null>(null)
  const [tab, setTab] = useTab<(typeof TABS)[number]>(TABS)

  useTitle(token.symbol)
  useEffect(() => remember({ kind: 'address', id: addr, label: token.symbol }), [addr, token.symbol])
  useEffect(() => {
    getPools(addr).then(setPools).catch(() => setPools([]))
  }, [addr])

  const views = useMemo(() => (all ?? []).filter((t) => t.base.toLowerCase() === addr || t.quote.toLowerCase() === addr).map((t) => marketView(t, addr)).sort((a, b) => b.trades - a.trades || b.volume - a.volume), [all, addr])
  const main = views[0]
  const market = main?.t.market
  const read = useTrades(market)
  const trades = all && !market ? NONE : read

  const prices = useUsdPrices([addr, ...views.map((v) => v.other)])
  const usd = usdOf(prices, addr)
  const price = usd ? Number(usd.price) : null
  const sym = (a: string) => assetSymbol(a, tokens)
  const trade = main ? tradeLink(`/trade/${addr}/${isNativeAsset(main.other) ? 'qrdx' : main.other.toLowerCase()}`) : null
  const copyOf = impersonates(token)
  const powers = token.issuer_powers
  const ext = Object.keys(token.extensions ?? {})
  const traded = views.reduce((s, v) => s + v.volume, 0)
  const paid = price != null || views.some((v) => dollarsPaid(v.t) !== null) ? views.reduce((s, v) => s + (dollarsPaid(v.t) ?? v.volume * (price ?? 0)), 0) : null
  const deals = views.reduce((s, v) => s + v.trades, 0)

  return (
    <>
      <PageHeader
        back={{ href: '/tokens', label: 'Tokens' }}
        badge={<TokenImage symbol={token.symbol} profile={profile} address={addr} size={48} />}
        title={[{ text: token.name }]}
        under={
          <div className="space-y-3">
            <p className="flex items-start gap-1.5 font-mono text-xs leading-relaxed text-muted-foreground">
              <span className="break-all">{addr}</span>
              <CopyButton value={addr} label="Copy address" />
            </p>
            <p className="flex flex-wrap items-center gap-1.5">
              <Pill tone="primary">{token.symbol}</Pill>
              <VerifiedMark address={addr} label />
              <ImpersonationPill token={token} />
              {token.mint_authority ? <Pill title="Its issuer can make more of it">More can be made</Pill> : <Pill>Fixed supply</Pill>}
              {token.freeze_authority && <Pill title="Its issuer can stop an account from moving it">Can be frozen</Pill>}
              {claimed && <ClaimedPill kind="token" />}
            </p>
          </div>
        }
        text={
          copyOf || claimed?.description || claimed?.website || claimed?.x || claimed?.telegram || claimed?.github || claimed?.discord ? (
            <span className="block space-y-3">
              {copyOf && (
                <span className="block rounded-lg border border-warn/35 px-4 py-3 text-[13px] text-foreground">
                  This is not the {copyOf.symbol} that QRDX verified. Anyone can give a token any name.{' '}
                  <Link href={`/address/${copyOf.address}`} className={cn(INK, 'decoration-foreground/40')}>
                    See the verified one
                  </Link>
                </span>
              )}
              {claimed?.description && <span className="block whitespace-pre-line break-words">{claimed.description}</span>}
              {claimed && <ProfileLinks profile={claimed} />}
            </span>
          ) : undefined
        }
        actions={
          <>
            <StarButton kind="address" id={addr} label={token.symbol} />
            <ProfileButton kind="token" subject={addr} signer={token.creator || null} label={token.symbol} profile={profile} />
            <ShareAddress address={addr} title={token.symbol} />
            {trade && (
              <PillButton arrow className="h-9 text-[13px]" onClick={() => window.open(trade, '_blank', 'noopener')}>
                Trade {token.symbol}
              </PillButton>
            )}
          </>
        }
      >
        <Stats
          items={[
            {
              label: 'Price',
              value: price != null ? fmtUsd(price) : main?.last ? `${fmtNum(main.last, 6)} ${sym(main.other)}` : all ? '—' : <Shimmer className="h-7 w-24" />,
              sub:
                usd?.change24h != null ? (
                  <span className={toneOf(usd.change24h)}>{fmtPct(usd.change24h)} in a day</span>
                ) : main?.last && !price ? (
                  <span className={toneOf(main.change)}>{main.change != null ? `${fmtPct(main.change)} in a day` : 'its last trade'}</span>
                ) : usd ? (
                  usd.source === 'route' ? 'worked out from pools here' : `from ${sentence(usd.source)}`
                ) : (
                  'no market yet'
                ),
            },
            { label: 'All of it', value: price != null ? fmtCompact(price * Number(token.total_supply), '$') : '—', sub: price != null ? 'price times supply' : 'needs a dollar price' },
            { label: 'Supply', value: fmtCompact(token.total_supply), sub: token.max_supply ? `of ${fmtCompact(token.max_supply)} at most` : token.mint_authority ? 'with no limit' : 'and never more' },
            { label: 'Traded today', value: all ? (paid != null ? fmtCompact(paid, '$') : fmtCompact(traded)) : <Shimmer className="h-7 w-20" />, sub: `${deals.toLocaleString('en-US')} trades on ${views.length} market${views.length === 1 ? '' : 's'}` },
          ]}
        />
      </PageHeader>

      <div className={cn(WRAP, 'pb-20')}>
        <div className="frost sticky top-14 z-20 -mx-4 border-b px-3 sm:-mx-8 sm:px-7">
          <LineTabs
            tabs={[
              { id: 'overview', label: 'Overview' },
              { id: 'markets', label: 'Where it trades', count: views.length || undefined },
              { id: 'holders', label: 'Who holds it' },
            ]}
            value={tab}
            onChange={setTab}
            label="Parts of this token"
            className="h-12"
          />
        </div>

        {tab === 'overview' && (
          <div className="rise-in mt-6 space-y-6">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_372px]">
              <Panel>
                {main ? (
                  <PriceChart market={main.t.market} invert={!main.isBase} height={400} label={`1 ${token.symbol} in ${sym(main.other)}`} usd={{ base: token.token_address, quote: main.other, quoteSymbol: sym(main.other) }} />
                ) : all ? (
                  <Nothing title="No price to draw yet" className="h-[440px]">
                    {token.symbol} has no market. Its price starts with the first pool or order.
                  </Nothing>
                ) : (
                  <Shimmer className="h-[446px] w-full" />
                )}
              </Panel>
              <TradesPanel view={main} symbol={token.symbol} against={main ? sym(main.other) : ''} trades={trades} />
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_372px]">
              <Panel title="What its issuer can still do to you">
                {!powers ? (
                  <Row k="Make more of it">{token.mint_authority ? <AddressLink address={token.mint_authority} /> : 'No one can'}</Row>
                ) : !powers.length ? (
                  <Nothing title="Nothing">No one can make more {token.symbol}, freeze it, or move it out of your account.</Nothing>
                ) : (
                  powers.map((p) => (
                    <div key={p.power} className="grid gap-x-6 gap-y-1 border-b border-foreground/[0.07] px-4 py-3.5 text-[13px] last:border-b-0 sm:grid-cols-[130px_minmax(0,1fr)] sm:px-5">
                      <span className="font-medium">{sentence(p.power)}</span>
                      <span className="leading-relaxed text-muted-foreground">
                        {sentence(p.what)}
                        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                          {(Array.isArray(p.by) ? p.by : [p.by]).map((a) => (
                            <AddressLink key={a} address={a} />
                          ))}
                        </span>
                      </span>
                    </div>
                  ))
                )}
              </Panel>
              <div className="space-y-6">
                <Converter symbol={token.symbol} price={price} other={main ? { symbol: sym(main.other), last: main.last } : null} />
                <Panel title="The token">
                  <Row k="Made by">
                    <AddressLink address={token.creator} />
                  </Row>
                  <Row k="In block">
                    <BlockLink height={token.created_height} />
                  </Row>
                  <Row k="Supply">{fmtNum(token.total_supply, 6)}</Row>
                  <Row k="At most">{token.max_supply ? fmtNum(token.max_supply, 6) : token.mint_authority ? 'No limit' : 'What there is now'}</Row>
                  <Row k="Decimals" hint="How finely one can be divided.">
                    {token.decimals}
                  </Row>
                  {token.ticker && <Row k="Holds the ticker">{token.ticker}</Row>}
                  {!!token.frozen_accounts && <Row k="Frozen accounts">{token.frozen_accounts}</Row>}
                  {ext.length > 0 && <Row k="Extensions">{ext.map(sentence).join(', ')}</Row>}
                </Panel>
              </div>
            </div>
          </div>
        )}

        {tab === 'markets' && (
          <div className="rise-in mt-6 space-y-6">
            <Panel title="Markets" right={`the price of 1 ${token.symbol}`}>
              {views.length ? (
                <Table
                  head={
                    <>
                      <th className={TH}>Against</th>
                      <th className={cn(TH, 'text-right')}>Price</th>
                      <th className={cn(TH, 'text-right')}>In dollars</th>
                      <th className={cn(TH, 'text-right')}>Today</th>
                      <th className={cn(TH, 'text-right')}>Traded today</th>
                      <th className={cn(TH, 'text-right')}>Trades</th>
                    </>
                  }
                >
                  {views.map((v) => {
                    const ou = usdOf(prices, v.other)
                    const link = tradeLink(`/trade/${addr}/${isNativeAsset(v.other) ? 'qrdx' : v.other.toLowerCase()}`)
                    return (
                      <tr key={v.t.market} {...(link ? { 'data-row': link } : {})} className="border-b border-foreground/[0.07] transition-colors last:border-b-0">
                        <td className={TD}>
                          <span className="flex items-center gap-2 font-medium">
                            {isNativeAsset(v.other) ? (
                              'QRDX'
                            ) : (
                              <Link href={`/address/${v.other}`} data-peek={`address:${v.other}`} className={INK}>
                                {sym(v.other)}
                              </Link>
                            )}
                            <VerifiedMark address={v.other} />
                            {(v.t.pools ?? 0) > 0 && (
                              <Pill>
                                {v.t.pools} pool{v.t.pools === 1 ? '' : 's'}
                              </Pill>
                            )}
                          </span>
                        </td>
                        <td className={cn(TD, 'text-right')}>
                          {v.last ? fmtNum(v.last, 8) : '—'} <span className="text-muted-foreground">{sym(v.other)}</span>
                        </td>
                        <td className={cn(TD, 'text-right text-muted-foreground')}>{ou && v.last ? fmtUsd(Number(v.last) * Number(ou.price)) : '—'}</td>
                        <td className={cn(TD, 'text-right', toneOf(v.change))}>{v.change != null ? fmtPct(v.change) : '—'}</td>
                        <td className={cn(TD, 'text-right')}>
                          {fmtCompact(v.volume)} <span className="text-muted-foreground">{token.symbol}</span>
                        </td>
                        <td className={cn(TD, 'text-right')}>{v.trades.toLocaleString('en-US')}</td>
                      </tr>
                    )
                  })}
                </Table>
              ) : all ? (
                <Nothing title="No market yet">Nobody trades {token.symbol} on the chain.</Nothing>
              ) : (
                <Shimmer className="m-5 h-20" />
              )}
            </Panel>
            <Panel title="Pools behind them">
              {pools?.length ? (
                <Table
                  head={
                    <>
                      <th className={TH}>Pool</th>
                      <th className={cn(TH, 'text-right')}>Fee</th>
                      <th className={cn(TH, 'text-right')}>Price</th>
                      <th className={cn(TH, 'text-right')}>Positions</th>
                      <th className={cn(TH, 'text-right')}>Holds its coins</th>
                    </>
                  }
                >
                  {pools.map((p) => {
                    const first = p.token0.toLowerCase() === addr
                    const other = first ? p.token1 : p.token0
                    return (
                      <tr key={p.pool_id} data-row={`/address/${p.holder_address}`} className="border-b border-foreground/[0.07] transition-colors last:border-b-0">
                        <td className={cn(TD, 'font-medium')}>
                          {token.symbol}/{sym(other)} {p.paused && <Pill tone="warn">Paused</Pill>}
                        </td>
                        <td className={cn(TD, 'text-right')}>{fmtNum(Number(p.fee_rate) * 100, 4)}%</td>
                        <td className={cn(TD, 'text-right')}>
                          {fmtNum(first ? n18(p.price) : inv(n18(p.price)), 8)} <span className="text-muted-foreground">{sym(other)}</span>
                        </td>
                        <td className={cn(TD, 'text-right')}>{p.positions}</td>
                        <td className={cn(TD, 'text-right')}>
                          <AddressLink address={p.holder_address} />
                        </td>
                      </tr>
                    )
                  })}
                </Table>
              ) : pools ? (
                <Nothing title="No pools" />
              ) : (
                <Shimmer className="m-5 h-20" />
              )}
            </Panel>
          </div>
        )}

        {tab === 'holders' && (
          <div className="rise-in mt-6">
            <TokenHolders token={token} pools={pools} trades={trades} />
          </div>
        )}
      </div>
    </>
  )
}

/** An amount of the token, and what it is worth now. Either side can be typed in. */
function Converter({ symbol, price, other }: { symbol: string; price: number | null; other: { symbol: string; last: string | null } | null }) {
  const rate = price ?? (other?.last ? Number(other.last) : null)
  const unit = price != null ? 'USD' : (other?.symbol ?? '')
  const [side, setSide] = useState<'token' | 'worth'>('token')
  const [text, setText] = useState('1')
  if (!rate) return null
  const typed = Number(text.replace(/,/g, ''))
  const answer = Number.isFinite(typed) ? (side === 'token' ? typed * rate : typed / rate) : NaN
  const show = Number.isFinite(answer) ? answer.toLocaleString('en-US', { maximumSignificantDigits: 7, useGrouping: false }) : ''
  const field = (mine: 'token' | 'worth', label: string) => (
    <label className="field flex h-11 items-center gap-3 px-3.5">
      <input
        inputMode="decimal"
        aria-label={`Amount in ${label}`}
        value={side === mine ? text : show}
        onFocus={() => {
          if (side !== mine) {
            setText(show)
            setSide(mine)
          }
        }}
        onChange={(e) => {
          setSide(mine)
          setText(e.target.value.replace(/[^\d.]/g, ''))
        }}
        className="num w-full min-w-0 bg-transparent text-[15px] outline-none"
      />
      <span className="shrink-0 text-[13px] text-muted-foreground">{label}</span>
    </label>
  )
  return (
    <Panel title="What is it worth?" bodyClassName="space-y-2 p-4 sm:p-5">
      {field('token', symbol)}
      {field('worth', unit)}
    </Panel>
  )
}
