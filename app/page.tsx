'use client'

import Link from 'next/link'
import { ArrowRight, Search } from 'lucide-react'
import { openSearch } from '@/components/chrome/SearchDialog'
import { ActivityChart, MostActive, OpsBreakdown, useActivityFigures } from '@/components/explorer/activity'
import { useChain } from '@/components/explorer/ChainProvider'
import { ChainTape, TapeKey } from '@/components/explorer/ChainTape'
import { RowsLoading } from '@/components/explorer/common'
import { EpochProgress, FinalityStrip } from '@/components/explorer/consensus'
import { useUsdPrices, usdOf } from '@/components/explorer/data'
import { useChainStats, useLiveBlocks, usePolled } from '@/components/explorer/hooks'
import { KeptShelf } from '@/components/explorer/KeptShelf'
import { LatestBlocksList } from '@/components/explorer/live-blocks'
import { LiveTransactions } from '@/components/explorer/LiveTransactions'
import { byStanding, useTokenRows } from '@/components/explorer/token-rows'
import { TokenCard } from '@/components/explorer/TokenCard'
import { Panel, fmtCompact, fmtPct, fmtUsd, toneOf } from '@/components/explorer/ui'
import { Block, Eyebrow, Feature, RiseText, Shimmer, Stats, WRAP } from '@/components/motion'
import { formatMs } from '@/lib/format'
import { LINKS, PAGES } from '@/lib/nav'
import { getStakingValidators } from '@/lib/qrdx/consensus'
import { cn } from '@/lib/utils'

const More = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="group flex items-center gap-1 text-xs text-foreground">
    {children} <ArrowRight className="h-3 w-3 transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5" />
  </Link>
)

export default function HomePage() {
  const { stream, network, clock } = useChain()
  const stats = useChainStats(64)
  const { blocks } = useLiveBlocks(9)
  const f = useActivityFigures()
  const { rows, ready } = useTokenRows({ native: true })
  const validators = usePolled(getStakingValidators, 30_000)
  const qrdx = usdOf(useUsdPrices(['QRDX']), 'QRDX')
  const active = (validators.data ?? []).filter((v) => v.status === 'active')
  const weight = active.reduce((s, v) => s + Number(v.weight), 0)
  const every = stats.avg100Ms ?? stats.avgSinceGenesisMs
  const cards = [...rows].filter((r) => r.market && !r.copy).sort(byStanding).slice(0, 4)

  return (
    <div>
      <section className="hero-glow border-b">
        <div className={cn(WRAP, 'pb-8 pt-10 sm:pt-16')}>
          <Eyebrow className="rise-in flex items-center gap-2.5">
            <span className={cn('h-1.5 w-1.5 rounded-full', stream.state === 'live' ? 'pulse-dot bg-bid text-bid' : 'bg-muted-foreground')} />
            {network.name}
          </Eyebrow>
          <div className="mt-5 grid items-end gap-x-12 gap-y-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
            <h1 className="text-balance text-[2.8rem] font-medium leading-[0.98] tracking-[-0.05em] sm:text-[4.6rem]">
              <RiseText parts={[{ text: 'The whole chain,' }, { text: 'live', serif: true }]} />
            </h1>
            <div className="rise-in" style={{ '--d': '260ms' } as React.CSSProperties}>
              <p className="max-w-md text-pretty text-[15px] leading-relaxed text-muted-foreground">
                {clock ? `A new block every ${formatMs(every ?? clock.slotMs)}. ` : ''}See each one as it is made, what is in it, and who did it.
              </p>
              <button type="button" onClick={openSearch} className="field press group mt-5 flex h-14 w-full items-center gap-3 rounded-2xl px-4 text-left hover:border-foreground/40">
                <Search className="h-[18px] w-[18px] text-muted-foreground transition-colors group-hover:text-foreground" />
                <span className="min-w-0 flex-1 truncate text-[15px] text-muted-foreground">Search a block, account, name or token</span>
                <kbd className="hidden rounded-md border border-foreground/15 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:block">/</kbd>
              </button>
            </div>
          </div>
          <div className="rise-in mt-10 sm:mt-14" style={{ '--d': '380ms' } as React.CSSProperties}>
            <ChainTape className="h-[132px]" />
            <TapeKey className="mt-2" />
          </div>
          <KeptShelf className="mt-7" />
        </div>
      </section>

      <div className={cn(WRAP, 'pb-20 pt-8')}>
        <Stats
          items={[
            { label: 'Blocks', value: stats.head >= 0 ? stats.head.toLocaleString('en-US') : '…', sub: stats.missedSinceGenesis != null ? `and only ${stats.missedSinceGenesis.toLocaleString('en-US')} slots missed` : 'since the first' },
            { label: 'Transactions', value: f.ready ? f.people.toLocaleString('en-US') : '…', sub: f.ready ? `from ${f.senders.toLocaleString('en-US')} account${f.senders === 1 ? '' : 's'} in the last ${f.reach}` : 'reading' },
            { label: 'Validators', value: validators.data ? String(active.length) : '…', sub: weight ? `${fmtCompact(weight)} QRDX behind them` : undefined },
            { label: 'QRDX', value: qrdx ? fmtUsd(Number(qrdx.price)) : '–', sub: qrdx?.change24h != null ? <span className={toneOf(qrdx.change24h)}>{fmtPct(qrdx.change24h)} today</span> : qrdx ? 'on trade.qrdx.org' : 'no price yet' },
          ]}
        />

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Panel title="Latest blocks" right={<More href="/blocks">All blocks</More>}>
            {blocks.length ? <LatestBlocksList rows={blocks} limit={8} /> : <RowsLoading rows={8} />}
          </Panel>
          <Panel title="Happening now" right={<More href="/transactions">All transactions</More>}>
            <LiveTransactions limit={8} />
          </Panel>
        </div>

        <Block label="Activity" right={<More href="/transactions">Look closer</More>}>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <Panel bodyClassName="p-4 sm:p-5">
              <ActivityChart height={214} />
            </Panel>
            <Panel bodyClassName="p-4 sm:p-5">
              <OpsBreakdown limit={4} />
              <div className="mt-5 border-t pt-4">
                <MostActive limit={4} />
              </div>
            </Panel>
          </div>
        </Block>

        {(!ready || cards.length > 0) && (
          <Block label="Tokens" right={<More href="/tokens">All tokens</More>}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{ready ? cards.map((r) => <TokenCard key={r.token.token_address} row={r} />) : Array.from({ length: 4 }, (_, i) => <Shimmer key={i} className="h-[214px] rounded-xl" />)}</div>
          </Block>
        )}

        <Block label="Finality" right={<More href="/consensus">How it works</More>}>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <Panel bodyClassName="p-4 sm:p-5">
              <FinalityStrip stats={stats} />
            </Panel>
            <Panel bodyClassName="flex h-full flex-col justify-between gap-6 p-4 sm:p-5">
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                Blocks are grouped into epochs of {clock?.slotsPerEpoch ?? 32} slots. Validators vote on each one; once two thirds of the stake agree, everything in it is settled for good.
              </p>
              {clock && <EpochProgress clock={clock} />}
            </Panel>
          </div>
        </Block>

        <Block label="Go deeper">
          <div className="grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
            {PAGES.filter((p) => p.href !== '/blocks' && p.href !== '/transactions')
              .slice(0, 9)
              .map((p) => (
                <Link key={p.href} href={p.href} className="group/more">
                  <Feature
                    title={
                      <span className="flex items-center justify-between">
                        {p.label}
                        <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform duration-500 ease-out-expo group-hover/more:translate-x-1 group-hover/more:text-foreground" />
                      </span>
                    }
                  >
                    {p.text}
                  </Feature>
                </Link>
              ))}
          </div>
          <p className="mt-10 text-[13px] text-muted-foreground">
            Press <kbd className="rounded-md border border-foreground/15 px-1.5 py-0.5 font-mono text-[11px]">?</kbd> for keyboard shortcuts, or read{' '}
            <a href={LINKS.guide} target="_blank" rel="noopener noreferrer" className="text-foreground underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground">
              the guide
            </a>
            .
          </p>
        </Block>
      </div>
    </div>
  )
}
