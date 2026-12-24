'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { blockWork } from '@/components/explorer/ChainTape'
import { useChain, useHead } from '@/components/explorer/ChainProvider'
import { AddressLink, CopyButton, ErrorState, INK, LoadingState, RowsLoading, StarButton, TimeAgo, formatPreciseTime } from '@/components/explorer/common'
import { slotTimeOf } from '@/components/explorer/consensus'
import { useAsync, useChainStats, useHeaders } from '@/components/explorer/hooks'
import { SettlingTrack } from '@/components/explorer/Settling'
import { CopyLink } from '@/components/explorer/Share'
import { TxRows } from '@/components/explorer/TxRows'
import { Panel, Row, TD, TH, Table } from '@/components/explorer/ui'
import { useTitle } from '@/components/explorer/useTitle'
import { Disclosure, Nothing, PageHeader, RollingNumber, Stats, Switch, WRAP } from '@/components/motion'
import { Hex } from '@/components/tx/Details'
import { formatDateTime, formatMs } from '@/lib/format'
import { remember } from '@/lib/kept'
import { opLabel } from '@/lib/ops'
import { blockTxCount, getBlock, strip0x, type ExplorerBlock } from '@/lib/qrdx'
import { getBlockTransactions, isOracleVote } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'

const ZERO_ROOT = /^0*$/
const n = (x: number) => x.toLocaleString('en-US')

function Mono({ value, empty = 'None' }: { value: string | null | undefined; empty?: string }) {
  if (!value) return <span className="text-muted-foreground">{empty}</span>
  return (
    <span className="inline-flex max-w-full items-start gap-1">
      <span className="break-all text-left font-mono text-xs leading-relaxed">{value}</span>
      <CopyButton value={value} />
    </span>
  )
}

export function BlockView({ number }: { number: string }) {
  const { clock, live } = useChain()
  const tip = useHead(500)
  const { data, loading, error, reload } = useAsync(() => getBlock(number), [number])
  const height = /^\d+$/.test(number) ? Number(number) : null
  // Stepping to a neighbour shows it at once: its header is already held. Failing that the block being
  // left stays up until the next is read, so nothing blinks.
  const is = (b: ExplorerBlock | null) => !!b && (height != null ? b.height === height : b.hash === strip0x(number).toLowerCase())
  const block = is(data) ? data : ((height != null ? live.detail(height) : null) ?? (loading ? data : null))
  const ahead = height != null && tip >= 0 && height > tip

  useEffect(() => {
    if (block) live.remember(block)
  }, [block, live])
  // A height the chain has not reached: open it as soon as it does.
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    if (ahead) setWaited(true)
    else if (waited) {
      setWaited(false)
      reload()
    }
  }, [ahead, waited, reload])

  if (ahead && !is(block)) {
    const left = height - tip
    return (
      <PageHeader
        back={{ href: '/blocks', label: 'Blocks' }}
        title={[{ text: `Block #${n(height)} is still` }, { text: 'to come', serif: true }]}
        text={`This page opens it the moment it is made${clock ? `, about ${formatMs(left * clock.slotMs)} from now` : ''}.`}
      >
        <p className="text-[3.4rem] font-medium leading-none tracking-[-0.05em] sm:text-[5rem]">
          <RollingNumber instant value={n(left)} />
        </p>
        <p className="mt-2 text-[13px] text-muted-foreground">block{left === 1 ? '' : 's'} to go</p>
      </PageHeader>
    )
  }
  if (!block)
    return (
      <div className={cn(WRAP, 'py-10')}>
        {loading ? <LoadingState label="Reading the block" /> : <ErrorState title="No such block" error={error ?? `Nothing on this chain goes by “${number}”.`} onRetry={reload} />}
      </div>
    )
  return <BlockDetail block={block} tip={tip} />
}

function BlockDetail({ block, tip }: { block: ExplorerBlock; tip: number }) {
  const router = useRouter()
  const { spec, clock, clockOffsetMs } = useChain()
  const header = block.header
  const { height } = block
  // Under two_block_deferral a block signs the state two blocks back (one back under deferred_execution alone).
  const features = spec?.active_features ?? []
  const rootLag = features.includes('two_block_deferral') ? 2 : features.includes('deferred_execution') ? 1 : 0
  const stats = useChainStats(0)
  const indexed = useAsync(() => getBlockTransactions(height).then((r) => ({ ...r, height })), [height])
  const [votes, setVotes] = useState(false)
  const hasNext = tip < 0 || height < tip

  useTitle(`Block #${n(height)}`)
  useEffect(() => remember({ kind: 'block', id: String(height) }), [height])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role=dialog]')) return
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT|CANVAS)$/.test(e.target.tagName)) return
      if (e.key === 'ArrowLeft' && height > 0) router.push(`/block/${height - 1}`, { scroll: false })
      if (e.key === 'ArrowRight' && hasNext) router.push(`/block/${height + 1}`, { scroll: false })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [router, height, hasNext])

  const around = useMemo(() => Array.from({ length: 33 }, (_, i) => height - 16 + i).filter((h) => h >= 0 && (tip < 0 || h <= tip)), [height, tip])
  const near = useHeaders(around, 2)
  const parent = near.get(height - 1)
  const made = slotTimeOf(clock, block)
  const madeAt = made != null ? made + clockOffsetMs / 1000 : block.timestamp
  const gap = parent?.slot != null && block.slot != null ? block.slot - parent.slot : null
  const turn = clock && block.slot != null ? (block.slot % clock.slotsPerEpoch) + 1 : null

  const mine = indexed.data?.height === height ? indexed.data.transactions : null
  const people = mine?.filter((t) => !isOracleVote(t)) ?? null
  const voteCount = mine ? mine.length - people!.length : 0
  const shown = mine && (votes ? mine : people!)
  const count = people?.length ?? blockWork(block).people
  const kinds = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of people ?? []) m.set(opLabel(t), (m.get(opLabel(t)) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [people])

  return (
    <div>
      <PageHeader
        back={{ href: '/blocks', label: 'Blocks' }}
        title={[{ text: 'Block' }, { text: `#${n(height)}` }]}
        under={
          <span className="flex items-start gap-1.5 text-muted-foreground">
            <span className="break-all font-mono text-xs leading-relaxed">{block.hash}</span>
            <CopyButton value={block.hash} label="Copy the hash" />
          </span>
        }
        text={
          height === 0 ? (
            'The first block. It set who held what when the chain began.'
          ) : (
            <span className="text-[16px]">
              Made by <AddressLink address={block.proposer} className="align-baseline text-foreground" />
              {gap != null && clock && (gap === 1 ? `, ${formatMs(clock.slotMs)} after the one before` : `, ${formatMs(gap * clock.slotMs)} after the one before: ${gap - 1} turn${gap === 2 ? '' : 's'} passed without a block`)}.
            </span>
          )
        }
        actions={
          <>
            <StarButton kind="block" id={String(height)} />
            <CopyLink />
            <span className="flex gap-1.5">
              <Step href={height > 0 ? `/block/${height - 1}` : null} label="The block before (←)">
                <ChevronLeft />
              </Step>
              <Step href={hasNext ? `/block/${height + 1}` : null} label="The block after (→)">
                <ChevronRight />
              </Step>
            </span>
          </>
        }
      >
        <Around heights={around} at={height} blocks={near} />
      </PageHeader>

      <div className={cn(WRAP, 'space-y-6 py-8')}>
        <Stats
          items={[
            { label: 'Made', value: madeAt ? <TimeAgo timestamp={madeAt} /> : '…', sub: madeAt ? (made != null ? formatPreciseTime(madeAt) : formatDateTime(madeAt)) : undefined },
            { label: 'Transactions', value: String(count), sub: voteCount ? `and ${voteCount} price vote${voteCount === 1 ? '' : 's'} by validators` : 'by people' },
            { label: 'Slot', value: turn && clock ? `${turn} of ${clock.slotsPerEpoch}` : '–', sub: block.epoch != null ? `in epoch ${n(block.epoch)}, number ${n(block.slot ?? 0)} since the start` : undefined },
            { label: 'Blocks on top', value: tip >= height ? n(tip - height) : '…', sub: tip >= height && clock ? `about ${formatMs((tip - height) * (stats.avg100Ms ?? clock.slotMs))} of them` : undefined },
          ]}
        />

        <Panel title="How settled it is" bodyClassName="px-4 py-5 sm:px-6 sm:py-6">
          <SettlingTrack block={block} first={{ title: 'Made' }} />
        </Panel>

        <Panel
          title="What is in it"
          right={
            <>
              {kinds.length > 1 && <span className="hidden sm:inline">{kinds.slice(0, 3).map(([k, c]) => `${c} ${k.toLowerCase()}`).join(', ')}</span>}
              {voteCount > 0 && (
                <label className="flex cursor-pointer items-center gap-2">
                  Price votes
                  <Switch small checked={votes} onChange={setVotes} label="Show validators' price votes" />
                </label>
              )}
            </>
          }
        >
          {!shown ? (
            indexed.error ? (
              <Nothing title="The index could not be read">{blockTxCount(block)} native transactions are in its header.</Nothing>
            ) : (
              <RowsLoading rows={3} />
            )
          ) : shown.length ? (
            <TxRows txs={shown} />
          ) : (
            <Nothing title={voteCount ? 'Only price votes' : 'An empty block'}>{voteCount ? 'Validators reported prices, and nobody else sent anything in this quarter of a second.' : 'Nobody sent anything while it was being made. Blocks keep their rhythm either way.'}</Nothing>
          )}
          {indexed.data && !indexed.data.complete && <p className="border-t px-5 py-3 text-xs text-muted-foreground">The first {n(shown?.length ?? 0)} are shown.</p>}
        </Panel>

        <Panel title="What the validator signed">
          {header.kind === 'pos' && (
            <>
              <Row k="Made by">
                <AddressLink address={header.proposer} avatar copy />
              </Row>
              <Row k="The block before" wrap>
                <span className="inline-flex items-start gap-1">
                  <Link href={`/block/${height - 1}`} data-peek={`block:${height - 1}`} className={cn(INK, 'break-all text-left font-mono text-xs')}>
                    {block.parentHash}
                  </Link>
                  <CopyButton value={block.parentHash ?? ''} />
                </span>
              </Row>
              <Row k="State" wrap hint="One fingerprint of every balance, order and contract. Any difference anywhere changes it.">
                <Mono value={header.stateRoot} />
                {rootLag > 0 && height >= rootLag && (
                  <span className="mt-1 block break-normal text-xs text-muted-foreground">
                    As it stood after block #{n(height - rootLag)}. Block #{n(height + rootLag)} signs what this one left.
                  </span>
                )}
              </Row>
              <Row k="Transactions" wrap hint="One fingerprint of the native transfers in it.">
                {ZERO_ROOT.test(header.transactionsRoot) ? <span className="text-muted-foreground">No native transfers</span> : <Mono value={header.transactionsRoot} />}
              </Row>
              <Row k="Randomness" wrap hint="The validator’s share of the randomness that decides who makes the blocks to come.">
                <Mono value={header.randaoReveal} />
              </Row>
              <Row k="Signature" hint="ML-DSA-65 is the post-quantum signature every QRDX block carries.">
                ML-DSA-65, {n(header.proposerSignatureBytes)} bytes
              </Row>
              <Row k="Recorded time">{formatDateTime(block.timestamp)}</Row>
              {header.graffiti && <Row k="Note">{header.graffiti}</Row>}
            </>
          )}
          {header.kind === 'genesis' && (
            <>
              <Row k="Network">
                {header.networkName}, chain {header.chainId}
              </Row>
              <Row k="Began">{formatDateTime(header.genesisTime)}</Row>
              <Row k="State" wrap>
                <Mono value={header.stateRoot} />
              </Row>
              <Row k="Randomness" wrap>
                <Mono value={header.randaoSeed} />
              </Row>
              <Row k="Began with">
                {header.prefundedAccounts} funded accounts, {header.systemWallets} system wallets, {header.validators} validators
              </Row>
              {header.systemWalletController && (
                <Row k="System wallets controlled by">
                  <AddressLink address={header.systemWalletController} copy />
                </Row>
              )}
            </>
          )}
          {header.kind === 'pow' && (
            <>
              <Row k="Miner">
                <AddressLink address={header.miner} copy />
              </Row>
              <Row k="Merkle root" wrap>
                <Mono value={header.merkleRoot} />
              </Row>
              <Row k="Difficulty">{header.difficulty}</Row>
              <Row k="Nonce">{header.nonce}</Row>
            </>
          )}
          <Row k="Size">{n(Math.round(block.contentBytes))} bytes</Row>
        </Panel>

        {header.kind === 'pos' && header.attestations.length > 0 && (
          <Panel title="Votes it carries" right={`${header.attestations.length} from validators`}>
            <Table
              head={
                <>
                  <th className={TH}>Validator</th>
                  <th className={cn(TH, 'text-right')}>Slot</th>
                  <th className={cn(TH, 'hidden text-right sm:table-cell')}>Moves finality</th>
                  <th className={cn(TH, 'hidden text-right md:table-cell')}>For block</th>
                </>
              }
            >
              {header.attestations.map((a, i) => (
                <tr key={`${a.validatorAddress}-${a.slot}-${i}`} className="border-b border-foreground/[0.07] last:border-b-0">
                  <td className={TD}>
                    <AddressLink address={a.validatorAddress} avatar />
                  </td>
                  <td className={cn(TD, 'text-right')}>{n(a.slot)}</td>
                  <td className={cn(TD, 'hidden text-right sm:table-cell')}>
                    epoch {n(a.sourceEpoch)} to {n(a.targetEpoch)}
                  </td>
                  <td className={cn(TD, 'hidden text-right md:table-cell')}>
                    <Link href={`/block/${a.blockHash}`} className={cn(INK, 'font-mono text-xs')}>
                      {a.blockHash.slice(0, 12)}…
                    </Link>
                  </td>
                </tr>
              ))}
            </Table>
          </Panel>
        )}

        <Disclosure card title="Its whole header" summary="JSON">
          <Hex value={JSON.stringify(block.header, null, 2)} />
        </Disclosure>
      </div>
    </div>
  )
}

function Step({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  const cls = 'press flex h-9 w-9 items-center justify-center rounded-full border border-foreground/15 [&_svg]:h-4 [&_svg]:w-4'
  return href ? (
    <Link href={href} scroll={false} aria-label={label} title={label} className={cn(cls, 'hover:border-foreground/40')}>
      {children}
    </Link>
  ) : (
    <span className={cn(cls, 'opacity-35')}>{children}</span>
  )
}

/** The blocks either side, as columns of what they hold. The one being read stands out; any other opens. */
function Around({ heights, at, blocks }: { heights: number[]; at: number; blocks: Map<number, ExplorerBlock> }) {
  const [over, setOver] = useState<number | null>(null)
  const lit = over ?? at
  const b = blocks.get(lit)
  const work = b ? blockWork(b) : null
  return (
    <div onPointerLeave={() => setOver(null)}>
      <div className="flex h-24 items-end gap-px">
        {heights.map((h) => {
          const x = blocks.get(h)
          const w = x ? blockWork(x) : null
          const prev = blocks.get(h - 1)
          const missed = x?.slot != null && prev?.slot != null ? x.slot - prev.slot - 1 : 0
          const dots = w ? 1 + Math.min(11, w.people * 2) + Math.min(1, w.votes) : 0
          return (
            <Link
              key={h}
              href={`/block/${h}`}
              scroll={false}
              aria-label={`Block ${h}`}
              aria-current={h === at ? 'true' : undefined}
              onPointerEnter={() => setOver(h)}
              className={cn('group relative flex h-full min-w-0 flex-1 flex-col-reverse items-center gap-[2.5px] rounded-md pb-2 outline-offset-[-2px]', h === at ? 'bg-foreground/[0.09]' : 'hover:bg-foreground/[0.05]', Math.abs(h - at) > 10 && 'max-sm:hidden')}
            >
              {w ? (
                Array.from({ length: dots }, (_, i) => <span key={i} className={cn('h-1 w-1 shrink-0 rounded-full bg-foreground transition-opacity', h === at ? '' : w.people ? 'opacity-70 group-hover:opacity-100' : 'opacity-30 group-hover:opacity-70')} />)
              ) : (
                <span className="h-0.5 w-0.5 rounded-full bg-foreground/25" />
              )}
              {missed > 0 && <span title={`${missed} slot${missed === 1 ? '' : 's'} missed before it`} className="absolute bottom-[7px] left-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full border border-ask" />}
              {h === at && <span className="absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-foreground" />}
            </Link>
          )
        })}
      </div>
      <p className="num mt-2.5 flex flex-wrap gap-x-4 font-mono text-[11px] text-muted-foreground">
        <span>
          <span className="text-foreground">#{n(lit)}</span> {work ? (work.people ? `${work.people} transaction${work.people === 1 ? '' : 's'}` : work.votes ? 'price votes only' : 'empty') : ''}
        </span>
        <span className="hidden sm:inline">← and → step through them</span>
      </p>
    </div>
  )
}

