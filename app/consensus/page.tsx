'use client'

import { useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronDown, Search } from 'lucide-react'
import { GROUPS, paramRows, type Group } from '@/components/consensus/params'
import { WhenIs } from '@/components/consensus/WhenIs'
import { useChain } from '@/components/explorer/ChainProvider'
import { CopyButton, formatPreciseTime, INK } from '@/components/explorer/common'
import { BlockTimeChart, EpochProgress, FinalityStrip, SlotMap } from '@/components/explorer/consensus'
import { useChainStats, usePolled, type ChainStats } from '@/components/explorer/hooks'
import { useTab } from '@/components/explorer/useTab'
import { Panel, Pill, Row } from '@/components/explorer/ui'
import { Collapse, LineTabs, Nothing, PageHeader, Segment, Shimmer, Stats, WRAP } from '@/components/motion'
import { getNodeMetrics } from '@/lib/qrdx'
import { epochMs, type ChainSpec, type SlotClock } from '@/lib/qrdx/consensus'
import { formatDuration, formatMs } from '@/lib/format'
import { cn } from '@/lib/utils'

const TABS = ['live', 'rules', 'upgrades'] as const

/** How the chain agrees: its clock, its blocks slot by slot, what is final, and the rules all of it runs by. */
export default function ConsensusPage() {
  const { spec, clock } = useChain()
  const [tab, setTab] = useTab<(typeof TABS)[number]>(TABS)
  const stats = useChainStats(96)
  const blockMs = stats.avg1000Ms ?? stats.avg100Ms ?? clock?.slotMs ?? null
  const behind = stats.currentSlot != null && stats.headBlock?.slot != null ? stats.currentSlot - stats.headBlock.slot : null

  return (
    <div>
      <PageHeader
        eyebrow="Consensus"
        title={[{ text: 'How everyone' }, { text: 'agrees', serif: true }]}
        text={`Time runs in slots of ${clock ? formatMs(clock.slotMs) : 'a fixed length'}. One validator, picked by stake, makes the block for each; the others vote, and once two thirds have, it can never change.`}
      >
        <Stats
          items={[
            { label: 'Slot', value: stats.currentSlot != null ? stats.currentSlot.toLocaleString('en-US') : '…', sub: behind == null ? 'reading the newest block' : behind <= 4 ? 'the newest block is on time' : `the newest block is ${behind} slots behind`, tone: behind != null && behind > 40 ? 'text-warn' : undefined },
            { label: 'Epoch', value: stats.currentEpoch != null ? stats.currentEpoch.toLocaleString('en-US') : '…', sub: clock && stats.slotInEpoch != null ? `slot ${stats.slotInEpoch + 1} of ${clock.slotsPerEpoch}` : undefined },
            { label: 'Slots used', value: stats.fillSinceGenesis != null ? `${(stats.fillSinceGenesis * 100).toFixed(2)}%` : '…', sub: stats.missedSinceGenesis != null ? `${stats.missedSinceGenesis.toLocaleString('en-US')} missed since the start` : undefined },
            { label: 'Final after', value: stats.finalityLagEpochs != null && clock ? formatMs(stats.finalityLagEpochs * epochMs(clock)) : '…', sub: stats.finalityLagEpochs != null ? `${stats.finalityLagEpochs} epoch${stats.finalityLagEpochs === 1 ? '' : 's'}` : undefined },
          ]}
        />
      </PageHeader>
      <div className={cn(WRAP, 'pb-20')}>
        <div className="frost sticky top-14 z-20 -mx-4 border-b px-3 sm:-mx-8 sm:px-7">
          <LineTabs
            tabs={[
              { id: 'live', label: 'Right now' },
              { id: 'rules', label: 'The rules' },
              { id: 'upgrades', label: 'Upgrades', count: spec?.forks.length || undefined },
            ]}
            value={tab}
            onChange={setTab}
            label="Parts of consensus"
            className="h-12"
          />
        </div>
        <div key={tab} className="rise-in mt-6">
          {tab === 'live' && <LiveNow stats={stats} clock={clock} />}
          {tab === 'rules' && <Rules spec={spec} clock={clock} blockMs={blockMs} />}
          {tab === 'upgrades' && <Upgrades spec={spec} blockMs={blockMs} />}
        </div>
      </div>
    </div>
  )
}

function LiveNow({ stats, clock }: { stats: ChainStats; clock: SlotClock | null }) {
  const metrics = usePolled(() => getNodeMetrics(), 8000)
  const longest = stats.intervals.length ? Math.max(...stats.intervals.map((i) => i.ms)) : null
  return (
    <div className="space-y-6">
      <Panel title="Every slot" right="Click a block to open it" bodyClassName="space-y-5 p-4 sm:p-6">
        {clock && <EpochProgress clock={clock} />}
        <SlotMap stats={stats} epochs={3} />
      </Panel>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_372px]">
        <Panel title="Time between blocks" right={stats.intervals.length ? `the last ${stats.intervals.length}` : undefined} bodyClassName="p-4 sm:p-5">
          <BlockTimeChart stats={stats} count={96} height={176} />
          <dl className="mt-4 grid grid-cols-3 gap-x-4 gap-y-3 border-t pt-4 sm:grid-cols-6">
            <Small k="Usually" v={formatMs(stats.p50Ms)} />
            <Small k="19 in 20 within" v={formatMs(stats.p95Ms)} />
            <Small k="Longest" v={formatMs(longest)} />
            <Small k="Over 100" v={formatMs(stats.avg100Ms, 1)} />
            <Small k="Over 1,000" v={formatMs(stats.avg1000Ms, 1)} />
            <Small k="Ever" v={formatMs(stats.avgSinceGenesisMs, 1)} />
          </dl>
        </Panel>
        <WhenIs stats={stats} />
      </div>
      <Panel title="On the way to final" bodyClassName="p-4 sm:p-5">
        <FinalityStrip stats={stats} shown={16} />
        {metrics.data?.finalizedEpoch != null && (
          <dl className="mt-4 grid grid-cols-3 gap-4 border-t pt-4">
            <Small k="Final" v={`epoch ${metrics.data.finalizedEpoch.toLocaleString('en-US')}`} />
            <Small k="Voted for once" v={metrics.data.justifiedEpoch != null ? `epoch ${metrics.data.justifiedEpoch.toLocaleString('en-US')}` : '–'} />
            <Small k="By this node’s count" v={metrics.data.finalityLagEpochs != null ? `${metrics.data.finalityLagEpochs} behind` : '–'} />
          </dl>
        )}
      </Panel>
    </div>
  )
}

const Small = ({ k, v }: { k: string; v: string }) => (
  <div>
    <dt className="text-[11px] text-muted-foreground">{k}</dt>
    <dd className="num mt-0.5 text-[13px] font-medium">{v}</dd>
  </div>
)

/** The chain's own settings, fixed when it began: every node has the same or is on another chain. */
function Rules({ spec, clock, blockMs }: { spec: ChainSpec | null; clock: SlotClock | null; blockMs: number | null }) {
  const [text, setText] = useState('')
  const [group, setGroup] = useState<Group | 'all'>('all')
  const all = useMemo(() => (spec ? paramRows(spec, clock, blockMs) : []), [spec, clock, blockMs])
  const q = text.trim().toLowerCase()
  const shown = all.filter((r) => (group === 'all' || r.group === group) && (!q || `${r.label} ${r.key} ${r.main}`.toLowerCase().includes(q)))
  const groups = GROUPS.filter((g) => all.some((r) => r.group === g))
  if (!spec)
    return (
      <Panel>
        <Nothing title="Not known">This network’s node does not say what its rules are.</Nothing>
      </Panel>
    )
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_372px]">
      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b p-3 sm:px-5">
          <label className="field flex h-9 w-full items-center gap-2 rounded-full px-3.5 sm:w-52">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Find a rule" aria-label="Find a rule" className="w-full bg-transparent text-[13px] outline-none placeholder:text-muted-foreground" />
          </label>
          <div className="no-bar -mx-3 max-w-[calc(100%+1.5rem)] overflow-x-auto px-3 sm:mx-0 sm:max-w-full sm:px-0">
            <Segment<Group | 'all'> label="Which rules" size="xs" quiet className="seg-scroll" value={group} onChange={setGroup} options={[{ value: 'all', label: 'All' }, ...groups.map((g) => ({ value: g, label: g }))]} />
          </div>
        </div>
        {!shown.length ? (
          <Nothing title="None like that" />
        ) : (
          shown.map((r, i) => (
            <div key={r.key} className="border-b border-foreground/[0.07] last:border-b-0">
              {(i === 0 || shown[i - 1].group !== r.group) && <div className="border-b border-foreground/[0.07] bg-foreground/[0.02] px-4 py-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground sm:px-5">{r.group}</div>}
              <div className="flex items-start justify-between gap-6 px-4 py-3 text-[13px] sm:px-5">
                <span className="min-w-0">
                  {r.label}
                  <span className="mt-0.5 block break-all font-mono text-[10.5px] text-muted-foreground">{r.key}</span>
                </span>
                <span className="num min-w-0 break-words text-right font-medium">
                  {r.main}
                  {r.sub && <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">{r.sub}</span>}
                </span>
              </div>
            </div>
          ))
        )}
      </Panel>
      <Panel title="Which chain this is">
        <Row k="Network">
          {spec.network} {spec.dev && <Pill tone="warn">For development</Pill>}
        </Row>
        <Row k="Chain ID">
          {spec.chain_id} <span className="text-muted-foreground">(0x{spec.chain_id.toString(16)})</span>
        </Row>
        <Row k="Began">{clock ? formatPreciseTime(clock.genesisMs / 1000) : <Shimmer className="h-4 w-28" />}</Row>
        <Row k="First block" wrap>
          <Copyable value={spec.genesis_block_hash} href="/block/0" />
        </Row>
        <Row k="Its rules, as a hash" hint="Two nodes with the same one follow the same rules." wrap>
          <Copyable value={spec.spec_hash} />
        </Row>
        <Row k="Upgrade ID">
          <span className="font-mono text-xs">{spec.fork_id.hash}</span>
        </Row>
        <Row k="This node runs">
          {spec.node_version}
          {spec.build ? <span className="text-muted-foreground"> (build {spec.build.version})</span> : null}
        </Row>
      </Panel>
    </div>
  )
}

/** Changes to the rules: planned ones with their countdown, and each feature a node knows of. */
function Upgrades({ spec, blockMs }: { spec: ChainSpec | null; blockMs: number | null }) {
  if (!spec)
    return (
      <Panel>
        <Nothing title="Not known">This network’s node does not list its upgrades.</Nothing>
      </Panel>
    )
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[372px_minmax(0,1fr)]">
      <Panel title="Planned">
        {!spec.forks.length ? (
          <Nothing title="None planned">An upgrade starts at a set block, and only if governance approved it in time.</Nothing>
        ) : (
          spec.forks.map((f) => (
            <div key={f.name} className="border-b border-foreground/[0.07] px-4 py-4 text-[13px] last:border-b-0 sm:px-5">
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-medium tracking-tight">{f.name}</span>
                <Pill tone={f.status?.startsWith('active') || f.status?.includes('approved') ? 'muted' : 'warn'}>{f.status ?? 'planned'}</Pill>
              </div>
              <p className="num mt-1.5 text-muted-foreground">
                At block {f.height.toLocaleString('en-US')}
                {f.blocks_until ? `, ${blockMs ? `in about ${formatDuration((f.blocks_until * blockMs) / 1000)}` : `${f.blocks_until.toLocaleString('en-US')} blocks away`}` : ''}
              </p>
              {f.features?.length ? <p className="mt-1.5 break-words font-mono text-[11px] text-muted-foreground">{f.features.join(', ')}</p> : null}
              {f.approval && <p className="num mt-1.5 text-xs text-muted-foreground">{f.approval.approved ? 'Approved by a vote on the chain.' : `Needs a vote by block ${f.approval.approve_by.toLocaleString('en-US')}.`}</p>}
            </div>
          ))
        )}
      </Panel>
      <Panel title="What this node knows how to do" right={`${spec.active_features.length} in use`}>
        {!Object.keys(spec.supported_features).length ? (
          <Nothing title="Only what the chain began with" />
        ) : (
          Object.entries(spec.supported_features).map(([name, what]) => {
            const on = spec.active_features.includes(name)
            const planned = spec.forks.find((f) => f.features?.includes(name))
            return (
              <Ability
                key={name}
                name={name}
                what={what}
                state={<Pill tone={on ? 'bid' : planned ? 'warn' : 'muted'}>{on ? (spec.genesis_features.includes(name) ? 'From the start' : 'In use') : planned ? `With ${planned.name}` : 'Not in use'}</Pill>}
              />
            )
          })
        )}
      </Panel>
    </div>
  )
}

/** One rule the node can run. Its own words for it are written for engineers, so they stay folded. */
function Ability({ name, what, state }: { name: string; what: string; state: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-foreground/[0.07] text-[13px] last:border-b-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-foreground/[0.03] sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="font-medium">{plainName(name)}</span>
          {!open && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{what}</span>}
        </span>
        {state}
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300', open && 'rotate-180')} />
      </button>
      <Collapse open={open}>
        <div className="px-4 pb-4 sm:px-5">
          <p className="max-w-2xl break-words leading-relaxed text-muted-foreground">{what}</p>
          <p className="mt-2 font-mono text-[11px] text-muted-foreground">{name}</p>
        </div>
      </Collapse>
    </div>
  )
}
const plainName = (n: string) =>
  n
    .split('_')
    .map((w, i) => (/^(evm|randao)$/.test(w) ? w.toUpperCase() : i ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')

function Copyable({ value, href }: { value: string; href?: string }) {
  return (
    <span className="inline-flex items-start gap-1">
      {href ? (
        <Link href={href} className={cn(INK, 'break-all text-left font-mono text-xs')}>
          {value}
        </Link>
      ) : (
        <span className="break-all text-left font-mono text-xs">{value}</span>
      )}
      <CopyButton value={value} />
    </span>
  )
}
