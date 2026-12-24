'use client'

import { ShieldCheck } from 'lucide-react'
import { AddressLink } from '@/components/explorer/common'
import { useAsync, usePolled } from '@/components/explorer/hooks'
import { Panel, Pill, Row, Table, TD, TH, fmtCompact, fmtNum } from '@/components/explorer/ui'
import { Nothing, PillButton, RollingNumber, Shimmer } from '@/components/motion'
import { spanWords } from '@/components/explorer/activity'
import { getBackstopVault, getProtocolAddresses } from '@/lib/qrdx/accounts'
import { tradeLink } from '@/lib/qrdx/indexed'
import { getUserVaults } from '@/lib/qrdx/trading'
import { cn } from '@/lib/utils'

/** Money put in together: the vault that stands behind every perpetual market, and those people lead. */
export function Vaults() {
  const vaults = usePolled(() => getUserVaults(), 30_000)
  const backstop = usePolled(() => getBackstopVault(), 30_000)
  const holder = useAsync(() => getProtocolAddresses(), [])
  const list = [...(vaults.data ?? [])].sort((a, b) => Number(b.nav) - Number(a.nav))
  const b = backstop.data
  const link = tradeLink('/vaults')
  const open = (positions: Record<string, { size: string }>) => Object.keys(positions).length
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[372px_minmax(0,1fr)]">
      <Panel>
        <div className="px-5 pt-5">
          <span className="flex items-center gap-2 text-sm font-medium">
            <ShieldCheck className="h-4 w-4" /> The backstop
          </span>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">It takes over positions that run out of money, so the other side is still paid. Anyone can put money in and share what it makes or loses.</p>
          <div className="mt-5 text-3xl font-medium tracking-[-0.03em]">{b ? <RollingNumber value={`$${fmtNum(b.nav, 2)}`} /> : backstop.loading ? <Shimmer className="h-9 w-32" /> : <span className="text-muted-foreground">Not known</span>}</div>
          <div className="mb-5 mt-1 text-xs text-muted-foreground">in it now</div>
        </div>
        {b && (
          <div className="border-t">
            <Row k="A share is worth">{b.share_value ? `$${fmtNum(b.share_value, 6)}` : 'No shares yet'}</Row>
            <Row k="Depositors">{b.depositors.toLocaleString('en-US')}</Row>
            <Row k="Positions it holds">{open(b.positions) || 'None'}</Row>
            <Row k="Money stays in for" hint="How long after a deposit it can be taken out.">
              {spanWords(b.lockup_seconds)}
            </Row>
            {holder.data && (
              <Row k="Its account">
                <AddressLink address={holder.data.backstop_vault} />
              </Row>
            )}
          </div>
        )}
      </Panel>
      <Panel title="Vaults people lead" right={list.length ? `${list.length}` : undefined}>
        {vaults.loading && !vaults.data ? (
          <div className="space-y-5 p-5">
            {[100, 94, 97].map((w) => (
              <Shimmer key={w} className="h-8" style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : vaults.data === null ? (
          <Nothing title="Not known">This network’s node does not list its vaults.</Nothing>
        ) : !list.length ? (
          <Nothing
            title="None yet"
            action={
              link && (
                <PillButton arrow variant="outline" className="h-9 text-[13px]" onClick={() => window.open(link, '_blank', 'noopener')}>
                  Start one on Trade
                </PillButton>
              )
            }
          >
            Whoever starts a vault trades for everyone in it, and keeps a set part of the profit.
          </Nothing>
        ) : (
          <Table
            head={
              <>
                <th className={TH}>Vault</th>
                <th className={cn(TH, 'text-right')}>In it</th>
                <th className={cn(TH, 'hidden text-right sm:table-cell')}>A share</th>
                <th className={cn(TH, 'hidden text-right md:table-cell')}>Leader keeps</th>
                <th className={cn(TH, 'hidden text-right md:table-cell')}>People</th>
                <th className={cn(TH, 'hidden text-right lg:table-cell')}>Positions</th>
              </>
            }
          >
            {list.map((v) => {
              const share = v.share_value ? Number(v.share_value) : null
              return (
                <tr key={v.vault} data-row={`/address/${v.vault}`} className="border-b border-foreground/[0.07] transition-colors last:border-b-0">
                  <td className={cn(TD, 'py-3')}>
                    <span className="flex items-center gap-2 font-medium">
                      {v.managed ? `${v.managed} liquidity` : v.name || 'Unnamed'} {v.managed && <Pill title="Run by the protocol: it quotes this market’s book">Protocol</Pill>}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{v.managed ? <AddressLink address={v.vault} /> : <>led by <AddressLink address={v.leader} /></>}</span>
                  </td>
                  <td className={cn(TD, 'text-right')}>{fmtCompact(v.nav, '$')}</td>
                  <td className={cn(TD, 'hidden text-right sm:table-cell', share && share > 1 ? 'text-bid' : share && share < 1 ? 'text-ask' : '')}>{share ? `$${fmtNum(share, 4)}` : '–'}</td>
                  <td className={cn(TD, 'hidden text-right md:table-cell')}>{(Number(v.profit_share) * 100).toFixed(0)}%</td>
                  <td className={cn(TD, 'hidden text-right md:table-cell')}>{v.holders.toLocaleString('en-US')}</td>
                  <td className={cn(TD, 'hidden text-right lg:table-cell')}>{open(v.positions)}</td>
                </tr>
              )
            })}
          </Table>
        )}
      </Panel>
    </div>
  )
}
