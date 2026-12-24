'use client'

import { useChain } from '@/components/explorer/ChainProvider'
import { useChainStats, useLiveBlocks, usePolled } from '@/components/explorer/hooks'
import { Panel, Row, fmtCompact, fmtNum } from '@/components/explorer/ui'
import { Nothing, PageHeader, PillButton, Shimmer, Stats, WRAP } from '@/components/motion'
import { StakeCalculator } from '@/components/staking/StakeCalculator'
import { useProposals, ValidatorSet } from '@/components/staking/ValidatorSet'
import { formatDuration, formatMs } from '@/lib/format'
import { getValidators } from '@/lib/qrdx'
import { epochMs, getStakingParams, getStakingPools, getStakingValidators, type StakingValidator } from '@/lib/qrdx/consensus'
import { tradeLink } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'

/** Staking reads; on a node without staking_*, the validator registry (no weights, delegation or rewards). */
async function loadValidators(): Promise<{ list: StakingValidator[]; staking: boolean }> {
  try {
    return { list: await getStakingValidators(), staking: true }
  } catch {
    const v = await getValidators()
    return {
      staking: false,
      list: v.map((x) => ({ address: x.address, status: x.status, stake: x.stake, effective_stake: x.effectiveStake, delegated: '0', weight: x.effectiveStake, earned: '0', activation_epoch: x.activationEpoch, exit_epoch: x.exitEpoch, slashed: x.slashed })),
    }
  }
}

/** Who makes the blocks, with how much behind them, and what staking with one of them pays. */
export default function ValidatorsPage() {
  const { clock } = useChain()
  const stats = useChainStats(0)
  const validators = usePolled(loadValidators, 15_000)
  const pools = usePolled(() => getStakingPools().catch(() => []), 30_000)
  const params = usePolled(() => getStakingParams().catch(() => null), 120_000)
  // Keeps the newest headers coming, so what each validator does is counted as it happens.
  useLiveBlocks(32)
  const read = useProposals()

  const list = validators.data?.list ?? null
  const active = (list ?? []).filter((v) => v.status === 'active')
  const weight = active.reduce((s, v) => s + Number(v.weight), 0)
  const delegated = (list ?? []).reduce((s, v) => s + Number(v.delegated), 0)
  const earned = (list ?? []).reduce((s, v) => s + Number(v.earned), 0)
  const people = (pools.data ?? []).reduce((s, p) => s + p.delegators, 0)
  const ep = clock ? epochMs(clock) : null
  const p = params.data
  const span = (epochs: number) => (ep ? formatDuration((epochs * ep) / 1000) : '–')
  const link = tradeLink('/stake')

  return (
    <div>
      <PageHeader
        eyebrow="Validators"
        title={[{ text: 'Who makes' }, { text: 'the blocks', serif: true }]}
        text="Validators put up QRDX to take turns making blocks, and vote on which ones are final. Anyone can stake with one of them and share what it earns."
        actions={
          link && (
            <PillButton arrow onClick={() => window.open(link, '_blank', 'noopener')}>
              Stake QRDX
            </PillButton>
          )
        }
      >
        <Stats
          items={[
            { label: 'Making blocks', value: list ? active.length.toLocaleString('en-US') : '…', sub: list ? (list.length > active.length ? `${list.length} in the set` : 'and voting') : 'reading' },
            { label: 'Staked', value: list ? fmtCompact(weight) : '…', sub: 'QRDX behind them' },
            { label: 'From others', value: list ? fmtCompact(delegated) : '…', sub: pools.data ? `QRDX from ${people.toLocaleString('en-US')} ${people === 1 ? 'person' : 'people'}` : 'QRDX' },
            { label: 'Paid so far', value: list ? fmtNum(earned, 2) : '…', sub: p ? `QRDX, at ${(p.reward_rate_bps_per_year / 100).toFixed(p.reward_rate_bps_per_year % 100 ? 2 : 0)}% a year` : 'QRDX' },
          ]}
        />
      </PageHeader>
      <div className={cn(WRAP, 'space-y-6 py-8')}>
        <ValidatorSet list={list} pools={pools.data ?? []} read={read} error={validators.error} />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <StakeCalculator params={p} pools={pools.data ?? []} epoch={ep} />
          <Panel title="The rules" right="Set by the chain">
            {p ? (
              <>
                <Row k="To be a validator">at least {fmtNum(p.min_validator_stake, 0)} QRDX</Row>
                <Row k="To stake with one">at least {fmtNum(p.min_delegation, 4)} QRDX</Row>
                <Row k="Reward">{(p.reward_rate_bps_per_year / 100).toFixed(2)}% a year, new QRDX</Row>
                <Row k="A validator keeps" hint="Its cut of what it earns for the people who stake with it. Each sets its own.">
                  {(p.default_commission_bps / 100).toFixed(0)}% unless it says otherwise
                </Row>
                <Row k="Starts to count" hint="How long new stake waits before it earns and votes.">
                  {p.warmup_epochs} epochs <span className="text-muted-foreground">({span(p.warmup_epochs)})</span>
                </Row>
                <Row k="Stops counting to leave" hint="It can still be punished until this is over.">
                  {p.unbonding_epochs.toLocaleString('en-US')} epochs <span className="text-muted-foreground">({span(p.unbonding_epochs)})</span>
                </Row>
                <Row k="Then paid out after">
                  {p.withdrawal_delay_epochs.toLocaleString('en-US')} epochs <span className="text-muted-foreground">({span(p.withdrawal_delay_epochs)})</span>
                </Row>
                <Row k="Caught cheating">loses half of its stake</Row>
                {clock && (
                  <Row k="An epoch">
                    {clock.slotsPerEpoch} slots of {formatMs(clock.slotMs)}, {formatMs(epochMs(clock))} in all
                  </Row>
                )}
                {stats.finalizedEpoch != null && ep && stats.finalityLagEpochs != null && (
                  <Row k="Final up to">
                    epoch {stats.finalizedEpoch.toLocaleString('en-US')} <span className="text-muted-foreground">({formatMs(stats.finalityLagEpochs * ep)} ago)</span>
                  </Row>
                )}
              </>
            ) : params.loading ? (
              <div className="space-y-5 p-5">
                {[100, 90, 96, 88].map((w) => (
                  <Shimmer key={w} className="h-4" style={{ width: `${w}%` }} />
                ))}
              </div>
            ) : (
              <Nothing title="Not known">This network’s node does not say what its staking rules are.</Nothing>
            )}
          </Panel>
        </div>
        {validators.data?.staking === false && <p className="text-xs text-muted-foreground">This node lists its validators without delegation or rewards.</p>}
      </div>
    </div>
  )
}
