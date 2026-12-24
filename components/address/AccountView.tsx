'use client'

import { useEffect, useState } from 'react'
import { ProfileButton } from '@/components/profile/ProfileButton'
import { ClaimedPill, ProfileAvatar, ProfileLinks } from '@/components/profile/ProfileBits'
import { ContractPanel } from '@/components/contract/ContractPanel'
import { AddressLink, CopyButton, ErrorState, StarButton, TimeAgo } from '@/components/explorer/common'
import { HistoryTable } from '@/components/explorer/HistoryTable'
import { ShareAddress } from '@/components/explorer/Share'
import { TxRows } from '@/components/explorer/TxRows'
import { useTab } from '@/components/explorer/useTab'
import { useTitle } from '@/components/explorer/useTitle'
import { Panel, Pill, Row, fmtCompact, fmtNum, fmtUsd } from '@/components/explorer/ui'
import { LineTabs, Nothing, PageHeader, Shimmer, Stats, WRAP } from '@/components/motion'
import { AccountNfts } from '@/components/nft/AccountNfts'
import { formatAddress, formatDateTime } from '@/lib/format'
import { remember, usePrivateName } from '@/lib/kept'
import { getKnownAddress } from '@/lib/known-addresses'
import { useProfile } from '@/lib/profiles/client'
import { accountId } from '@/lib/qrdx/account-id'
import { canSign } from '@/lib/qrdx/accounts'
import { assetSymbol, isOracleVote } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'
import { ACTIVITY_LEGEND, AccountActivity, AccountHabits, Legend } from './AccountActivity'
import { AccountHoldings } from './AccountHoldings'
import { AccountTrading } from './AccountTrading'
import { ControlsPanel, RolePanel, actsForOthers, roleTitle } from './AccountRole'
import { PrivateName } from './PrivateName'
import { useAccount } from './useAccount'

const FORMAT: Record<string, string> = {
  pq: 'Post-quantum key',
  multisig: 'Multisig',
  evm: 'EVM address',
  protocol: 'No key',
  legacy: 'Legacy address',
}

const TABS = ['overview', 'transactions', 'nfts', 'trading', 'contract'] as const
type Tab = (typeof TABS)[number]

/** An account of any kind: a key's, a multisig's, a contract's, or one the protocol keeps for itself. */
export function AccountView({ address }: { address: string }) {
  const known = getKnownAddress(address)
  const profile = useProfile('account', address)
  const mine = usePrivateName(address)
  const a = useAccount(address)
  const [tab, setTab] = useTab<Tab>(TABS)
  const [start, setStart] = useState<{ cursor: string; label: string } | null>(null)
  const { summary, history, kind, authority, role } = a

  const validator = summary?.validator
  // Curated names win over what an owner says about themselves; the reader's own name wins over both.
  const claimed = known ? null : (profile?.profile ?? null)
  const what = kind ? roleTitle(kind, role, (x) => assetSymbol(x, a.tokens)) : authority?.multisig ? 'Multisig' : validator ? 'Validator' : summary?.isContract ? 'Contract' : 'Account'
  const title = mine ?? known?.name ?? a.primary ?? claimed?.name ?? what
  useTitle(`${title} ${formatAddress(address, 8, 6)}`)
  useEffect(() => remember({ kind: 'address', id: address, label: title === 'Account' ? undefined : title }), [address, title])

  if (a.error && !summary)
    return (
      <div className={cn(WRAP, 'py-10')}>
        <ErrorState title="The account could not be read" error={a.error} onRetry={() => window.location.reload()} />
      </div>
    )

  const total = a.holdings.reduce((s, h) => s + (h.usd ?? 0), 0)
  const people = (history ?? []).filter((t) => !isOracleVote(t) && t.kind !== 'genesis')
  const last = people[0]
  const first = a.complete ? history?.[history.length - 1] : undefined
  const counted = history?.length ?? 0
  const perpEquity = Number(a.perp?.equity ?? 0)
  const inContracts = accountId(address)
  const tabs = [
    { id: 'overview' as Tab, label: 'Overview' },
    { id: 'transactions' as Tab, label: 'Transactions' },
    ...(summary?.isContract ? [{ id: 'contract' as Tab, label: 'Contract' }] : []),
    { id: 'nfts' as Tab, label: 'NFTs', count: a.nfts?.length || undefined },
    { id: 'trading' as Tab, label: 'Trading', count: (a.orders?.length ?? 0) + (a.lp?.length ?? 0) + a.positions.length || undefined },
  ]
  const shown = tabs.some((t) => t.id === tab) ? tab : 'overview'
  const hasRole = !!kind || !!authority?.multisig
  const runs = actsForOthers(a.controlled, authority)

  return (
    <>
      <PageHeader
        back={{ href: '/addresses', label: 'Accounts' }}
        badge={<ProfileAvatar address={address} profile={known ? null : profile} size={48} fallbackImage={known?.image} />}
        title={[{ text: title, serif: !!mine }]}
        under={
          <div className="space-y-3">
            <p className="flex min-w-0 items-start gap-1.5 font-mono text-xs leading-relaxed text-muted-foreground">
              <span className="min-w-0 break-all">{address}</span>
              <CopyButton value={address} label="Copy address" />
            </p>
            <p className="flex flex-wrap items-center gap-1.5">
              {title !== what && <Pill tone="primary">{what}</Pill>}
              {a.primary && a.primary !== title && (
                <Pill tone="primary" title="Its QNS name: set by the account, and shown only while the name points back here">
                  {a.primary}
                </Pill>
              )}
              {claimed && <ClaimedPill kind="account" />}
              {summary?.format && FORMAT[summary.format] && !(summary.format === 'multisig' && what === 'Multisig') && (
                <Pill title={summary.format === 'pq' ? 'It signs with ML-DSA-65, which a quantum computer cannot forge' : summary.format === 'protocol' ? 'No key can sign for it: the protocol moves what it holds, by its own rules' : undefined}>{FORMAT[summary.format]}</Pill>
              )}
              {validator && <Pill tone={validator.status === 'active' ? 'bid' : 'warn'}>{validator.status === 'active' ? 'Validating' : validator.status}</Pill>}
              {summary?.isContract && what !== 'Contract' && <Pill>Contract</Pill>}
            </p>
          </div>
        }
        text={
          known?.description || claimed?.description || claimed?.website || claimed?.x || claimed?.telegram || claimed?.github || claimed?.discord ? (
            <span className="block space-y-3">
              {(known?.description ?? claimed?.description) && <span className="block whitespace-pre-line break-words">{known?.description ?? claimed?.description}</span>}
              {claimed && <ProfileLinks profile={claimed} />}
            </span>
          ) : undefined
        }
        actions={
          <>
            <StarButton kind="address" id={address} label={title === 'Account' ? undefined : title} />
            <PrivateName address={address} />
            {/* A profile is signed by the address itself: protocol accounts have no key. */}
            {canSign(address) && <ProfileButton kind="account" subject={address} signer={address} label="this address" profile={known ? null : profile} />}
            <ShareAddress address={address} title={title} />
          </>
        }
      >
        <Stats
          items={[
            {
              label: 'Worth',
              value: a.counted ? (total > 0 ? fmtUsd(total) : a.holdings.length ? 'No price' : '$0') : <Shimmer className="h-7 w-28" />,
              sub: a.counted ? `${a.holdings.length} kind${a.holdings.length === 1 ? '' : 's'} of coin, at today’s prices` : 'Counting',
            },
            {
              label: 'QRDX',
              value: summary ? fmtNum(summary.balance, Number(summary.balance) >= 1000 ? 2 : 6) : <Shimmer className="h-7 w-24" />,
              sub: summary && a.qrdxUsd ? fmtUsd(Number(summary.balance) * Number(a.qrdxUsd.price)) : 'the chain’s own coin',
            },
            {
              label: 'Transactions',
              value: history ? `${people.length.toLocaleString('en-US')}${a.complete ? '' : '+'}` : <Shimmer className="h-7 w-16" />,
              sub: last ? (
                <>
                  last one <TimeAgo timestamp={last.timestamp} />
                </>
              ) : history && counted ? (
                'only price votes lately'
              ) : (
                'none yet'
              ),
            },
            validator
              ? { label: 'Stake', value: fmtCompact(validator.effectiveStake), sub: `QRDX that counts, of ${fmtCompact(validator.stake)} put up` }
              : { label: 'Perps equity', value: perpEquity > 0 ? fmtNum(perpEquity, 2) : '—', sub: a.positions.length ? `${a.positions.length} open position${a.positions.length === 1 ? '' : 's'}` : 'no open position' },
          ]}
        />
      </PageHeader>

      <div className={cn(WRAP, 'pb-20')}>
        <div className="frost sticky top-14 z-20 -mx-4 border-b px-3 sm:-mx-8 sm:px-7">
          <LineTabs tabs={tabs} value={shown} onChange={setTab} label="Parts of this account" className="h-12" />
        </div>

        {shown === 'overview' && (
          <div className="rise-in mt-6 space-y-6">
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_372px]">
              <div className="min-w-0 space-y-6">
                {hasRole && <RolePanel kind={kind} authority={authority} data={role} />}
              <Panel title="What it has been doing" right={<Legend items={ACTIVITY_LEGEND} />} bodyClassName="p-4 sm:p-5">
                <AccountActivity
                  history={history}
                  complete={a.complete}
                  onPick={(s) => {
                    setStart(s)
                    setTab('transactions')
                  }}
                />
              </Panel>
                <AccountHoldings account={a} />
                {runs && <ControlsPanel address={address} controlled={a.controlled} authority={authority} />}
            <Panel
              title="Latest transactions"
              right={
                people.length > 6 ? (
                  <button type="button" onClick={() => setTab('transactions')} className="text-foreground underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground">
                    See them all
                  </button>
                ) : undefined
              }
            >
              {!history ? (
                <div className="space-y-4 p-5">
                  {[100, 90, 94, 86].map((w) => (
                    <Shimmer key={w} className="h-7" style={{ width: `${w}%` }} />
                  ))}
                </div>
              ) : people.length ? (
                <TxRows txs={people.slice(0, 6)} fresh={a.fresh} />
              ) : (
                <Nothing title={counted ? 'Only price votes lately' : 'No transactions yet'}>{counted ? 'This validator reports prices to the chain. The Transactions tab can show those too.' : 'The first one shows here within a second of happening.'}</Nothing>
              )}
            </Panel>
              </div>
              <div className="min-w-0 space-y-6">
              <Panel title="At a glance">
                {first && <Row k="First seen">{first.timestamp ? formatDateTime(first.timestamp) : 'In the first block'}</Row>}
                <Row k="Last active">{last ? formatDateTime(last.timestamp) : '—'}</Row>
                {summary?.nonce != null && summary.nonce > 0 && (
                  <Row k="Contract calls sent" hint="Its nonce: how many EVM transactions it has signed.">
                    {summary.nonce.toLocaleString('en-US')}
                  </Row>
                )}
                {!!a.names?.length && (
                  <Row k="Names" wrap>
                    {a.names.join(', ')}
                  </Row>
                )}
                {inContracts !== address.toLowerCase() && (
                  <Row k="In contracts" hint="The 20-byte address contracts know this account by. Both name the same account and the same coins.">
                    <span className="inline-flex items-center gap-1">
                      <span className="font-mono text-xs">{formatAddress(inContracts, 8, 6)}</span>
                      <CopyButton value={inContracts} label="Copy its address in contracts" />
                    </span>
                  </Row>
                )}
                {authority?.subaccount_of && (
                  <Row k="Sub-account of">
                    <AddressLink address={authority.subaccount_of} />
                  </Row>
                )}
                {authority && authority.controllers.length > 0 && (
                  <div className="flex items-start justify-between gap-4 border-b border-foreground/[0.07] px-4 py-2.5 text-[13px] last:border-b-0 sm:px-5">
                    <span className="text-muted-foreground">Signed for by</span>
                    <span className="flex min-w-0 flex-col items-end gap-1">
                      {authority.controllers.map((c) => (
                        <span key={c.address}>
                          <AddressLink address={c.address} />
                          {c.members ? ` (${c.members.threshold} of ${c.members.members.length})` : ''}
                        </span>
                      ))}
                    </span>
                  </div>
                )}
                {authority && !authority.own_key && !kind && <Row k="Its own key">Off: only the accounts above sign</Row>}
                {authority && authority.delay > 0 && <Row k="Changes wait for">{Math.round(authority.delay / 3600)} hours</Row>}
                {authority && authority.pending_changes.length > 0 && <Row k="Changes waiting">{authority.pending_changes.length}</Row>}
                {validator && (
                  <>
                    <Row k="Validating since">{validator.activationEpoch != null ? `epoch ${validator.activationEpoch.toLocaleString('en-US')}` : '—'}</Row>
                    {validator.exitEpoch != null && <Row k="Leaves at">epoch {validator.exitEpoch.toLocaleString('en-US')}</Row>}
                    <Row k="Slashed" hint="Whether it lost stake for signing two blocks for one slot.">
                      {validator.slashed ? <span className="text-ask">Yes</span> : 'Never'}
                    </Row>
                  </>
                )}
              </Panel>
                <Panel title="What it does most">
                  <AccountHabits address={address} history={history} tokens={a.tokens} />
                </Panel>
              </div>
            </div>
          </div>
        )}

        {shown === 'transactions' && (
          <Panel className="rise-in mt-6">
            <HistoryTable load={a.load} address={address} live start={start ? { ...start, clear: () => setStart(null) } : null} />
          </Panel>
        )}
        {shown === 'contract' && (
          <div className="rise-in mt-6">
            <ContractPanel address={address} />
          </div>
        )}
        {shown === 'nfts' && (
          <div className="rise-in mt-6">
            <AccountNfts nfts={a.nfts} />
          </div>
        )}
        {shown === 'trading' && (
          <div className="rise-in mt-6">
            <AccountTrading address={address} account={a} />
          </div>
        )}
      </div>
    </>
  )
}
