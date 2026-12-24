'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useChain, useHead } from '@/components/explorer/ChainProvider'
import { AddressLink, INK } from '@/components/explorer/common'
import { usePolled } from '@/components/explorer/hooks'
import { Panel, Row, fmtCompact } from '@/components/explorer/ui'
import { Journey } from '@/components/governance/Journey'
import { ProposalCard } from '@/components/governance/Proposal'
import { TryVote } from '@/components/governance/TryVote'
import { Nothing, PageHeader, Segment, Shimmer, Stats, WRAP } from '@/components/motion'
import { formatDuration } from '@/lib/format'
import { getGovernanceStatus, getProposals, getStakingValidators } from '@/lib/qrdx/consensus'
import { cn } from '@/lib/utils'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'executed', label: 'Done' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'vetoed', label: 'Vetoed' },
  { value: 'expired', label: 'Ran out' },
] as const
type Filter = (typeof FILTERS)[number]['value']

const POWERS: { title: string; text: string }[] = [
  { title: 'Spend from the treasury', text: 'Send QRDX from one of the chain’s own wallets.' },
  { title: 'Approve an upgrade', text: 'Without a vote, a planned change to the rules never starts.' },
  { title: 'List or close a market', text: 'A perpetual on something outside the chain, priced by the validators.' },
  { title: 'Pause the bridge', text: 'Stop deposits from being paid out here, and let them go on again.' },
  { title: 'End the master key', text: 'Take the founding key’s power over the chain’s wallets away early.' },
  { title: 'Declare a quantum emergency', text: 'Turn off the older kind of key for good, once it can be broken.' },
]

/** How the chain changes its mind: what is up for a vote, who votes, and what has to happen before anything does. */
export default function GovernancePage() {
  const head = useHead(1000)
  const { clock } = useChain()
  const [filter, setFilter] = useState<Filter>('all')
  const status = usePolled(() => getGovernanceStatus(), 10_000)
  const proposals = usePolled(() => getProposals(filter === 'all' ? undefined : filter, 200), 10_000, [filter])
  // The committee is keyed by lower-case address; show each as its validator writes it.
  const validators = usePolled(() => getStakingValidators().catch(() => []), 60_000)
  const canonical = useMemo(() => new Map((validators.data ?? []).map((v) => [v.address.toLowerCase(), v.address])), [validators.data])
  const display = (a: string) => canonical.get(a.toLowerCase()) ?? a
  // A block in nearly every slot, so a height still to come has a time, give or take.
  const inBlocks = (blocks: number) => (clock ? formatDuration(Math.max(0, (blocks * clock.slotMs) / 1000)) : `${blocks.toLocaleString('en-US')} blocks`)

  const s = status.data
  const p = s?.params ?? {}
  const committee = s ? Object.entries(s.committee).sort((a, b) => Number(b[1]) - Number(a[1])) : null
  const need = (p.GOV_APPROVAL_THRESHOLD_BPS ?? 6667) / 10_000
  const vetoAt = p.GOV_VETO_THRESHOLD_QRDX ?? 0
  const master = s?.master_controller
  const steps = [
    { id: 'vote', title: 'Vote', blocks: p.GOV_VOTING_PERIOD_BLOCKS ?? 0, text: `A validator proposes, and validators vote with what is staked with them. It passes the moment ${(need * 100).toFixed(1)}% say yes, and fails once that can no longer happen.` },
    { id: 'wait', title: 'Wait', blocks: p.GOV_TIMELOCK_BLOCKS ?? 0, text: `Nothing happens yet. Anyone can lock QRDX against it: at ${fmtCompact(vetoAt)} it is stopped. Whatever is locked comes back when it is settled.` },
    { id: 'do', title: 'Carry out', blocks: p.GOV_EXECUTION_WINDOW_BLOCKS ?? 0, text: 'Anyone can now carry it out, with one transaction. If no one does in this time, it is gone.' },
  ]

  return (
    <div>
      <PageHeader eyebrow="Governance" title={[{ text: 'How the chain' }, { text: 'changes', serif: true }]} text="Validators propose and vote. People who hold QRDX can stop what they pass. Nothing takes effect before there was time to.">
        <Stats
          items={[
            { label: 'Open now', value: s ? s.open_proposals.toLocaleString('en-US') : status.error ? '–' : '…', sub: s?.open_proposals ? 'being voted on, or waiting' : 'nothing is up for a vote' },
            { label: 'To pass', value: s ? `${(need * 100).toFixed(1)}%` : '…', sub: 'of the staked weight says yes' },
            { label: 'To stop it', value: s ? fmtCompact(vetoAt) : '…', sub: 'QRDX locked against it' },
            {
              label: 'Master key',
              value: s ? master!.authority ? 'Still on' : 'Off' : '…',
              sub: s ? (master!.authority ? (head >= 0 && head < master!.sunset_height ? `ends by itself in ${inBlocks(master!.sunset_height - head)}` : `ends at block ${master!.sunset_height.toLocaleString('en-US')}`) : master!.frozen_at != null ? 'ended by a vote' : 'ended by itself') : undefined,
            },
          ]}
        />
      </PageHeader>
      <div className={cn(WRAP, 'space-y-6 py-8')}>
        {status.error && !s ? (
          <Panel>
            <Nothing title="Not known">This network’s node does not answer questions about governance.</Nothing>
          </Panel>
        ) : (
          <>
            <Panel
              title="Proposals"
              right={
                <span className="no-bar block max-w-[62vw] overflow-x-auto">
                  <Segment<Filter> label="Which proposals" size="xs" quiet className="seg-scroll" value={filter} onChange={setFilter} options={FILTERS} />
                </span>
              }
            >
              {!proposals.data ? (
                proposals.error ? (
                  <Nothing title="Could not be read">{proposals.error}</Nothing>
                ) : (
                  <div className="space-y-6 p-5">
                    <Shimmer className="h-10 w-full" />
                    <Shimmer className="h-10 w-full" />
                  </div>
                )
              ) : !proposals.data.length ? (
                <Nothing title={filter === 'all' ? 'None yet' : 'None of those'}>{filter === 'all' ? 'The first proposal a validator makes shows here, with its vote as it goes.' : null}</Nothing>
              ) : (
                proposals.data.map((x) => <ProposalCard key={x.id} proposal={x} head={head} inBlocks={inBlocks} display={display} vetoAt={vetoAt} />)
              )}
            </Panel>

            <Panel title="What a proposal goes through" right="Each as wide as it is long" bodyClassName="p-4 sm:p-6">
              {s ? <Journey steps={steps.map((x) => ({ ...x, when: inBlocks(x.blocks) }))} /> : <Shimmer className="h-40 w-full" />}
            </Panel>

            <div className="grid items-start gap-6 lg:grid-cols-2">
              <div className="space-y-6">
                <TryVote committee={committee} display={display} need={need} />
                {s && (
                  <Panel title="Upgrades waiting for a yes">
                    {!s.scheduled_forks.length && !s.fork_approvals.length ? (
                      <Nothing title="None planned">
                        Planned changes to the rules are listed under{' '}
                        <Link href="/consensus?tab=upgrades" className={INK}>
                          Consensus
                        </Link>
                        .
                      </Nothing>
                    ) : (
                      <>
                        {s.scheduled_forks.map((f) => (
                          <Row key={f.name} k={f.name}>
                            block {f.height.toLocaleString('en-US')} <span className="text-muted-foreground">({f.approval?.approved ? 'approved' : `needs a yes by ${f.approval?.approve_by?.toLocaleString('en-US') ?? '–'}`})</span>
                          </Row>
                        ))}
                        {s.fork_approvals.map((a) => (
                          <Row key={`${a.fork}:${a.definition_hash}`} k={a.fork}>
                            approved in block {a.approved_at.toLocaleString('en-US')}
                          </Row>
                        ))}
                      </>
                    )}
                  </Panel>
                )}
              </div>
              <div className="space-y-6">
                <Panel title="What it can do">
                  {POWERS.map((x) => (
                    <div key={x.title} className="border-b border-foreground/[0.07] px-4 py-3 text-[13px] last:border-b-0 sm:px-5">
                      <span className="font-medium">{x.title}</span>
                      <span className="mt-0.5 block leading-relaxed text-muted-foreground">{x.text}</span>
                    </div>
                  ))}
                </Panel>
              </div>
            </div>

            {s && (
              <Panel title="Small print" bodyClassName="sm:grid sm:grid-cols-2">
                <Row k="Locked against proposals at">
                  <AddressLink address={s.veto_escrow} />
                </Row>
                <Row k="Upgrades need a yes" hint="Early enough that no short branch can undo it.">
                  {(p.GOV_FORK_APPROVAL_LEAD_BLOCKS ?? 0).toLocaleString('en-US')} blocks ahead <span className="text-muted-foreground">({inBlocks(p.GOV_FORK_APPROVAL_LEAD_BLOCKS ?? 0)})</span>
                </Row>
                <Row k="Votes count">as staked when it was made</Row>
                <Row k="Master key ends at">block {master!.sunset_height.toLocaleString('en-US')}</Row>
              </Panel>
            )}
          </>
        )}
      </div>
    </div>
  )
}
