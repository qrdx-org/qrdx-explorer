'use client'

import { FindDeposit } from '@/components/bridge/FindDeposit'
import { HowItMoves } from '@/components/bridge/HowItMoves'
import { AddressLink, BlockLink, CopyButton, TxLink } from '@/components/explorer/common'
import { usePolled } from '@/components/explorer/hooks'
import { Meter, Panel, Pill, Row, Table, TD, TH, fmtNum } from '@/components/explorer/ui'
import { Nothing, PageHeader, Shimmer, Stats, WRAP } from '@/components/motion'
import { getBridgeAssets, getBridgeGuardrails, getBridgeHeads, getBridgeWithdrawals, getDoomsday, type BridgeAsset, type BridgeHead } from '@/lib/qrdx/consensus'
import { cn } from '@/lib/utils'

const WITHDRAWALS = 1000

/** Names for the source chains the bridge is likely to name; others show their id. */
const CHAINS: Record<number, string> = { 1: 'Ethereum', 10: 'Optimism', 56: 'BNB Chain', 137: 'Polygon', 8453: 'Base', 42161: 'Arbitrum', 11155111: 'Sepolia', 421614: 'Arbitrum Sepolia' }
const chainName = (id: number) => CHAINS[id] ?? `chain ${id}`

const span = (s: number) => (s % 86400 === 0 ? `${s / 86400} day${s === 86400 ? '' : 's'}` : s % 3600 === 0 ? `${s / 3600} hour${s === 3600 ? '' : 's'}` : `${Math.round(s / 60)} minutes`)
const short = (a: string) => `${a.slice(0, 10)}…${a.slice(-6)}`

/** Made today of a coin: the node keeps [day, amount] per token address, and an older day counts for nothing. */
function usedOf(byDay: Record<string, unknown>, asset: BridgeAsset | undefined, period: number): number | null {
  if (!asset) return null
  const of = Object.entries(byDay).find(([k]) => k.toLowerCase() === asset.token_address.toLowerCase())?.[1]
  if (!Array.isArray(of)) return 0
  return Number(of[0]) === Math.floor(Date.now() / 1000 / period) ? Number(of[1]) : 0
}

/** Coins from other chains: how they come and go, what guards them, and where a deposit or withdrawal has got to. */
export default function BridgePage() {
  const assets = usePolled(() => getBridgeAssets(), 60_000)
  const withdrawals = usePolled(() => getBridgeWithdrawals(1, WITHDRAWALS), 15_000)
  const guard = usePolled(() => getBridgeGuardrails().catch(() => null), 60_000)
  const doom = usePolled(() => getDoomsday().catch(() => null), 60_000)
  // The heads of every chain the bridge names: its assets' and its canaries'.
  const chainKey = [...new Set([...(assets.data ?? []).map((a) => a.chain), ...Object.keys(doom.data?.canaries ?? {}).map(Number)])].sort((a, b) => a - b).join(',')
  const heads = usePolled(
    async () => {
      const chains = chainKey ? chainKey.split(',').map(Number) : []
      const all = await Promise.all(chains.map((c) => getBridgeHeads(c).catch(() => [] as BridgeHead[])))
      return all.map((h, i) => ({ chain: chains[i], count: h.length, newest: h[h.length - 1] ?? null }))
    },
    30_000,
    [chainKey]
  )
  const list = assets.data ?? []
  const symbolOf = new Map(list.map((a) => [`${a.chain}:${a.source_token.toLowerCase()}`, a]))
  const out = [...(withdrawals.data ?? [])].reverse()
  const chains = [...new Set(list.map((a) => a.chain))]
  const g = guard.data
  const d = doom.data
  const off = !!assets.error && !assets.data

  return (
    <div>
      <PageHeader eyebrow="Bridge" title={[{ text: 'Coins from' }, { text: 'elsewhere', serif: true }]} text="A coin can be locked on another chain and used here. The validators watch the lock, and no key anywhere can make a bridged coin out of nothing.">
        <Stats
          items={[
            { label: 'Coins', value: assets.data ? list.length.toLocaleString('en-US') : off ? '–' : '…', sub: list.length ? list.map((a) => a.symbol).slice(0, 4).join(', ') : assets.data ? 'none on this network yet' : undefined },
            { label: 'Coming in', value: g ? (g.mint_paused || g.doomsday ? 'Paused' : 'Open') : guard.loading ? '…' : '–', sub: g ? (g.doomsday ? 'an old key type was broken' : g.mint_paused ? 'by a vote' : 'deposits are paid out here') : undefined, tone: g?.mint_paused || g?.doomsday ? 'text-warn' : undefined },
            { label: 'Withdrawals', value: withdrawals.data ? `${withdrawals.data.length.toLocaleString('en-US')}${withdrawals.data.length >= WITHDRAWALS ? '+' : ''}` : withdrawals.error ? '–' : '…', sub: 'burned here to be paid out there' },
            { label: 'Emergency', value: d ? (d.triggered ? 'Yes' : 'No') : doom.loading ? '…' : '–', sub: d ? (d.triggered ? 'the old keys no longer work' : 'no old key has been broken') : undefined, tone: d?.triggered ? 'text-ask' : undefined },
          ]}
        />
      </PageHeader>
      <div className={cn(WRAP, 'space-y-6 py-8')}>
        {off ? (
          <Panel>
            <Nothing title="No bridge here">This network’s node does not answer questions about a bridge.</Nothing>
          </Panel>
        ) : (
          <>
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
              <HowItMoves from={chains.length === 1 ? chainName(chains[0]) : 'Another chain'} window={g ? span(g.deposit_window) : null} />
              <FindDeposit assets={list} chainName={chainName} />
            </div>

            <Panel title="What can cross">
              {!assets.data ? (
                <Shimmer className="m-5 h-10" />
              ) : !list.length ? (
                <Nothing title="Nothing on this network yet">Which coins can cross is part of the chain’s rules. This network’s name none.</Nothing>
              ) : (
                <Table
                  head={
                    <>
                      <th className={TH}>Coin</th>
                      <th className={TH}>From</th>
                      <th className={cn(TH, 'hidden md:table-cell')}>Here it is</th>
                      <th className={cn(TH, 'text-right')}>Used here</th>
                    </>
                  }
                >
                  {list.map((a) => (
                    <tr key={a.token_address} data-row={`/address/${a.token_address}`} className="border-b border-foreground/[0.07] transition-colors last:border-b-0">
                      <td className={cn(TD, 'font-medium')}>{a.symbol}</td>
                      <td className={TD}>
                        {chainName(a.chain)}
                        <span className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                          {short(a.source_token)} <CopyButton value={a.source_token} />
                        </span>
                      </td>
                      <td className={cn(TD, 'hidden md:table-cell')}>
                        <AddressLink address={a.token_address} />
                      </td>
                      <td className={cn(TD, 'text-right')}>{fmtNum(a.supply, 4)}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>

            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Panel title="What guards it" right={g ? <Pill tone={g.mint_paused ? 'warn' : 'muted'}>{g.mint_paused ? 'Paused by a vote' : 'Open'}</Pill> : undefined}>
                {!g ? (
                  guard.loading ? (
                    <Shimmer className="m-5 h-16" />
                  ) : (
                    <Nothing title="Not known">This node does not say what limits its bridge.</Nothing>
                  )
                ) : (
                  <>
                    <Row k="A deposit is good for" hint="Older ones are given back on the other chain.">
                      {span(g.deposit_window)}
                    </Row>
                    <Row k="Stopped by">a vote of the validators</Row>
                    {Object.entries(g.mint_limits).map(([sym, l]) => {
                      const used = usedOf(g.minted_by_day, list.find((a) => a.symbol === sym), g.mint_period)
                      return (
                        <div key={sym} className="border-b border-foreground/[0.07] px-4 py-3 text-[13px] last:border-b-0 sm:px-5">
                          <div className="flex justify-between gap-4">
                            <span className="text-muted-foreground">{sym}</span>
                            <span className="num text-right">
                              {used != null && `${fmtNum(used, 2)} of `}
                              {fmtNum(l.per_day, 2)} every {span(g.mint_period)}, {fmtNum(l.cap, 2)} in all
                            </span>
                          </div>
                          {used != null && <Meter value={used / Math.max(1e-9, Number(l.per_day))} className="mt-2" />}
                        </div>
                      )
                    })}
                    {!Object.keys(g.mint_limits).length && <Row k="Most that can come in">{list.length ? 'No limit set' : 'No coins to limit yet'}</Row>}
                  </>
                )}
              </Panel>
              <Panel title="If old keys are broken" right={d ? <Pill tone={d.triggered ? 'ask' : 'muted'}>{d.triggered ? 'It happened' : 'Not happened'}</Pill> : undefined}>
                {!d ? (
                  doom.loading ? (
                    <Shimmer className="m-5 h-16" />
                  ) : (
                    <Nothing title="Not known">This node does not report on it.</Nothing>
                  )
                ) : (
                  <>
                    {d.triggered && (
                      <>
                        <Row k="When">{new Date(d.triggered.time * 1000).toLocaleString()}</Row>
                        <Row k="In block">
                          <BlockLink height={d.triggered.height} />
                        </Row>
                        <Row k="Why" wrap>
                          {d.triggered.cause}
                        </Row>
                      </>
                    )}
                    {Object.entries(d.canaries).map(([chain, address]) => (
                      <Row key={chain} k={`Bait on ${chainName(Number(chain))}`}>
                        <span className="inline-flex items-center gap-1 font-mono text-xs">
                          {short(address)} <CopyButton value={address} />
                        </span>
                      </Row>
                    ))}
                    {!Object.keys(d.canaries).length && <Row k="Bait accounts">none on this network</Row>}
                    <p className="px-4 py-3.5 text-[13px] leading-relaxed text-muted-foreground sm:px-5">
                      A bait account sits on another chain, with an older kind of key that no one should be able to use. If it ever signs, a quantum computer broke that key: nothing more comes in over the bridge, and accounts with such keys move to new ones.
                    </p>
                  </>
                )}
              </Panel>
            </div>

            {(heads.data?.length ?? 0) > 0 && (
              <Panel title="What the validators last saw there">
                <Table
                  head={
                    <>
                      <th className={TH}>Chain</th>
                      <th className={cn(TH, 'text-right')}>Block</th>
                      <th className={cn(TH, 'hidden md:table-cell')}>State</th>
                      <th className={cn(TH, 'text-right')}>Made</th>
                    </>
                  }
                >
                  {heads.data!.map((h) => (
                    <tr key={h.chain} className="border-b border-foreground/[0.07] last:border-b-0">
                      <td className={cn(TD, 'font-medium')}>{chainName(h.chain)}</td>
                      <td className={cn(TD, 'text-right')}>{h.newest ? h.newest.height.toLocaleString('en-US') : '–'}</td>
                      <td className={cn(TD, 'hidden font-mono text-xs text-muted-foreground md:table-cell')}>{h.newest ? `${h.newest.state_root.slice(0, 18)}…` : 'nothing yet'}</td>
                      <td className={cn(TD, 'text-right text-muted-foreground')}>{h.newest ? new Date(h.newest.timestamp * 1000).toLocaleString() : '–'}</td>
                    </tr>
                  ))}
                </Table>
              </Panel>
            )}

            <Panel title="Withdrawals" right={out.length ? 'Newest first' : undefined}>
              {!withdrawals.data ? (
                withdrawals.error ? (
                  <Nothing title="Could not be read">{withdrawals.error}</Nothing>
                ) : (
                  <Shimmer className="m-5 h-10" />
                )
              ) : !out.length ? (
                <Nothing title="None yet">Each coin sent back to its own chain is listed here from the moment it is burned.</Nothing>
              ) : (
                <>
                  <Table
                    head={
                      <>
                        <th className={cn(TH, 'w-14')}>#</th>
                        <th className={TH}>From</th>
                        <th className={cn(TH, 'hidden sm:table-cell')}>To</th>
                        <th className={cn(TH, 'text-right')}>Amount</th>
                        <th className={cn(TH, 'hidden text-right md:table-cell')}>Block</th>
                        <th className={cn(TH, 'hidden text-right lg:table-cell')}>Transaction</th>
                      </>
                    }
                  >
                    {out.map((w) => (
                      <tr key={w.id} data-row={`/tx/${w.tx_hash}`} className="border-b border-foreground/[0.07] transition-colors last:border-b-0">
                        <td className={cn(TD, 'text-muted-foreground')}>{w.id}</td>
                        <td className={TD}>
                          <AddressLink address={w.from} />
                        </td>
                        <td className={cn(TD, 'hidden sm:table-cell')}>
                          <span className="font-mono text-xs">{short(w.to)}</span>
                          <span className="block text-[11px] text-muted-foreground">on {chainName(w.chain)}</span>
                        </td>
                        <td className={cn(TD, 'text-right font-medium')}>
                          {fmtNum(w.amount, 6)} {symbolOf.get(`${w.chain}:${w.token.toLowerCase()}`)?.symbol ?? ''}
                        </td>
                        <td className={cn(TD, 'hidden text-right md:table-cell')}>
                          <BlockLink height={w.height} />
                        </td>
                        <td className={cn(TD, 'hidden text-right lg:table-cell')}>
                          <TxLink hash={w.tx_hash} />
                        </td>
                      </tr>
                    ))}
                  </Table>
                  <p className="border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">Paying out happens on the other chain. This list shows what was burned here, not whether it was paid out yet.</p>
                </>
              )}
            </Panel>
          </>
        )}
      </div>
    </div>
  )
}
