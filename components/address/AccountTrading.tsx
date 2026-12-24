'use client'

import { Panel, Pill, Table, TD, TH, fmtNum, toneOf } from '@/components/explorer/ui'
import { Meter } from '@/components/explorer/ui'
import { Nothing, PillButton, Stats } from '@/components/motion'
import { assetSymbol, tradeLink } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'
import type { Account } from './useAccount'

const R = cn(TH, 'text-right')

/** Open orders, liquidity and perps positions. */
export function AccountTrading({ address, account }: { address: string; account: Account }) {
  const { orders, lp, perp, positions, tokens } = account
  const sym = (a: string) => assetSymbol(a, tokens)
  const margin = perp && Number(perp.equity) > 0 ? perp : null
  const portfolio = /^0xPQ/.test(address) ? tradeLink(`/portfolio?address=${address}`) : null
  const link = portfolio && (
    <PillButton variant="outline" arrow onClick={() => window.open(portfolio, '_blank', 'noopener')} className="h-9 text-[13px]">
      Profit and loss on QRDX Trade
    </PillButton>
  )
  if (!margin && !positions.length && !orders?.length && !lp?.length)
    return (
      <Panel>
        <Nothing title="Nothing open" action={link}>
          No orders on a book, no liquidity in a pool and no perps position.
        </Nothing>
      </Panel>
    )
  const used = margin && Number(margin.equity) > 0 ? Number(margin.maintenance_margin) / Number(margin.equity) : 0
  return (
    <div className="space-y-6">
      {link && <div className="flex justify-end">{link}</div>}
      {margin && (
        <div>
          <Stats
            items={[
              { label: 'Perps equity', value: fmtNum(margin.equity, 2), sub: assetSymbol(margin.collateral_token, tokens) || 'collateral' },
              { label: 'Put in', value: fmtNum(margin.collateral, 2), sub: 'collateral' },
              { label: 'Free to take out', value: fmtNum(margin.withdrawable, 2), sub: 'not held by a position' },
              { label: 'Must stay above', value: fmtNum(margin.maintenance_margin, 2), sub: 'or positions are closed for it' },
            ]}
          />
          {used > 0 && <Meter value={used} tone={used > 0.8 ? 'bg-ask' : used > 0.5 ? 'bg-warn' : 'bg-foreground'} className="mt-3" />}
        </div>
      )}
      {positions.length > 0 && (
        <Panel title="Perps positions">
          <Table
            head={
              <>
                <th className={TH}>Market</th>
                <th className={R}>Size</th>
                <th className={R}>Entry</th>
                <th className={R}>Mark</th>
                <th className={R}>Liquidated at</th>
                <th className={R}>Profit so far</th>
              </>
            }
          >
            {positions.map(([id, p]) => (
              <tr key={id} className="border-b border-foreground/[0.07] last:border-b-0">
                <td className={TD}>
                  <span className="flex items-center gap-2">
                    <span className="font-medium">{id}</span>
                    <Pill tone={Number(p.size) > 0 ? 'bid' : 'ask'}>
                      {Number(p.size) > 0 ? 'Long' : 'Short'} {fmtNum(p.leverage, 1)}×
                    </Pill>
                  </span>
                </td>
                <td className={cn(TD, 'text-right')}>{fmtNum(p.size.replace('-', ''))}</td>
                <td className={cn(TD, 'text-right text-muted-foreground')}>{fmtNum(p.entry_price, 2)}</td>
                <td className={cn(TD, 'text-right')}>{fmtNum(p.mark_price, 2)}</td>
                <td className={cn(TD, 'text-right text-muted-foreground')}>{p.liquidation_price ? fmtNum(p.liquidation_price, 2) : '—'}</td>
                <td className={cn(TD, 'text-right font-medium', toneOf(p.unrealized_pnl))}>{fmtNum(p.unrealized_pnl, 2)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}
      {!!orders?.length && (
        <Panel title={`Open orders (${orders.length})`}>
          <Table
            head={
              <>
                <th className={TH}>Market</th>
                <th className={R}>Amount</th>
                <th className={R}>Price</th>
                <th className={cn(R, 'w-40')}>Filled</th>
              </>
            }
          >
            {orders.map((o) => {
              const [a, b] = o.pair.split(':')
              const done = Number(o.amount) > 0 ? Number(o.filled) / Number(o.amount) : 0
              return (
                <tr key={o.order_id} className="border-b border-foreground/[0.07] last:border-b-0">
                  <td className={TD}>
                    <span className="flex items-center gap-2">
                      <span className="font-medium">
                        {sym(a)}/{sym(b)}
                      </span>
                      <Pill tone={o.side === 'buy' ? 'bid' : 'ask'}>{o.side === 'buy' ? 'Buy' : 'Sell'}</Pill>
                    </span>
                  </td>
                  <td className={cn(TD, 'text-right')}>
                    {fmtNum(o.amount)} <span className="text-muted-foreground">{sym(a)}</span>
                  </td>
                  <td className={cn(TD, 'text-right')}>
                    {fmtNum(o.price, 8)} <span className="text-muted-foreground">{sym(b)}</span>
                  </td>
                  <td className={cn(TD, 'text-right text-muted-foreground')}>
                    {(done * 100).toFixed(done > 0 && done < 0.1 ? 1 : 0)}%
                    <Meter value={done} className="mt-1.5" />
                  </td>
                </tr>
              )
            })}
          </Table>
        </Panel>
      )}
      {!!lp?.length && (
        <Panel title={`In liquidity pools (${lp.length})`}>
          <Table
            head={
              <>
                <th className={TH}>Pool</th>
                <th className={R}>Holds</th>
                <th className={R}>Fees earned</th>
                <th className={R}>Now</th>
              </>
            }
          >
            {lp.map((p) => {
              const href = tradeLink(`/pools/${p.pool_id}`)
              return (
                <tr key={p.position_id} {...(href ? { 'data-row': href } : {})} className="border-b border-foreground/[0.07] transition-colors last:border-b-0">
                  <td className={cn(TD, 'font-medium')}>
                    {sym(p.token0)}/{sym(p.token1)}
                  </td>
                  <td className={cn(TD, 'text-right')}>
                    {fmtNum(p.amount0)} <span className="text-muted-foreground">{sym(p.token0)}</span> + {fmtNum(p.amount1)} <span className="text-muted-foreground">{sym(p.token1)}</span>
                  </td>
                  <td className={cn(TD, 'text-right text-muted-foreground')}>
                    {fmtNum(p.fees0)} {sym(p.token0)} + {fmtNum(p.fees1)} {sym(p.token1)}
                  </td>
                  <td className={cn(TD, 'text-right')}>
                    <Pill tone={p.in_range ? 'bid' : 'warn'}>{p.in_range ? 'Earning' : 'Out of range'}</Pill>
                  </td>
                </tr>
              )
            })}
          </Table>
        </Panel>
      )}
    </div>
  )
}
