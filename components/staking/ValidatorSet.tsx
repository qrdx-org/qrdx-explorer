'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useLive } from '@/components/explorer/ChainProvider'
import { AddressLink, BlockLink, StarButton } from '@/components/explorer/common'
import { Meter, Panel, Pill, Table, TD, TH, fmtNum } from '@/components/explorer/ui'
import { Nothing, Segment, Shimmer } from '@/components/motion'
import type { StakingPool, StakingValidator } from '@/lib/qrdx/consensus'
import { cn } from '@/lib/utils'

/** What each validator did in the blocks read since the page opened: blocks made, votes cast, its last block. */
export function useProposals() {
  const headers = useLive((l) => l.headers())
  return useMemo(() => {
    const by = new Map<string, { made: number; last: number; votes: number }>()
    const of = (a: string) => {
      const k = a.toLowerCase()
      let e = by.get(k)
      if (!e) by.set(k, (e = { made: 0, last: -1, votes: 0 }))
      return e
    }
    for (const b of headers) {
      if (b.proposer) {
        const e = of(b.proposer)
        e.made++
        e.last = Math.max(e.last, b.height)
      }
      if (b.header.kind === 'pos') for (const a of b.header.attestations) of(a.validatorAddress).votes++
    }
    return { by, headers }
  }, [headers])
}

type Which = 'all' | 'active' | 'pending' | 'exiting' | 'exited'
const WORDS: Record<string, string> = { active: 'Making blocks', pending: 'Waiting to start', exiting: 'Leaving', exited: 'Left' }

/** Everyone who stakes to make blocks, by how much says who is picked. Point at a part of the bar to find its row. */
export function ValidatorSet({ list, pools, read, error }: { list: StakingValidator[] | null; pools: StakingPool[]; read: ReturnType<typeof useProposals>; error: string | null }) {
  const [which, setWhich] = useState<Which>('all')
  const [at, setAt] = useState<string | null>(null)
  const total = (list ?? []).filter((v) => v.status === 'active').reduce((s, v) => s + Number(v.weight), 0)
  const sorted = useMemo(() => [...(list ?? [])].sort((a, b) => Number(b.weight) - Number(a.weight)), [list])
  const shown = sorted.filter((v) => which === 'all' || v.status === which)
  const active = sorted.filter((v) => v.status === 'active')
  const poolOf = useMemo(() => new Map(pools.map((p) => [p.validator.toLowerCase(), p])), [pools])
  const kinds = (['active', 'pending', 'exiting', 'exited'] as const).filter((k) => sorted.some((v) => v.status === k))

  // How few of them together hold over a third: without those votes, nothing becomes final.
  let sum = 0
  let few = 0
  for (const v of active) {
    if (sum * 3 > total) break
    sum += Number(v.weight)
    few++
  }

  return (
    <Panel
      title="The set"
      right={
        kinds.length > 1 ? (
          <Segment<Which> label="Which validators" size="xs" quiet value={which} onChange={setWhich} options={[{ value: 'all', label: 'All' }, ...kinds.map((k) => ({ value: k as Which, label: WORDS[k] }))]} />
        ) : undefined
      }
    >
      {!list ? (
        error ? (
          <Nothing title="Could not be read">{error}</Nothing>
        ) : (
          <div className="space-y-5 p-5">
            <Shimmer className="h-9 w-full" />
            <Shimmer className="h-9 w-full" />
          </div>
        )
      ) : (
        <>
          {active.length > 0 && (
            <div className="border-b p-4 sm:p-5">
              <div className="flex h-9 gap-[2px] overflow-hidden rounded-lg" onPointerLeave={() => setAt(null)}>
                {active.map((v, i) => (
                  <Link
                    key={v.address}
                    href={`/address/${v.address}`}
                    aria-label={`${((Number(v.weight) / total) * 100).toFixed(1)}% of the weight`}
                    onPointerEnter={() => setAt(v.address)}
                    className="block min-w-[3px] bg-foreground transition-opacity duration-300"
                    style={{ width: `${(Number(v.weight) / total) * 100}%`, opacity: at ? (at === v.address ? 1 : 0.25) : Math.max(0.35, 0.95 - i * 0.12) }}
                  />
                ))}
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
                {active.length === 1 ? (
                  <>
                    <span className="text-foreground">One validator holds all of the weight.</span> It makes every block, and with it offline the chain stops.
                  </>
                ) : (
                  <>
                    <span className="text-foreground">
                      {few} of {active.length} hold over a third of the weight.
                    </span>{' '}
                    With {few === 1 ? 'that one' : 'those'} offline, blocks go on but nothing becomes final.
                  </>
                )}
              </p>
            </div>
          )}
          {!shown.length ? (
            <Nothing title="None" />
          ) : (
            <Table
              head={
                <>
                  <th className={TH}>Validator</th>
                  <th className={cn(TH, 'text-right')}>Weight</th>
                  <th className={cn(TH, 'hidden text-right lg:table-cell')}>Its own</th>
                  <th className={cn(TH, 'hidden text-right md:table-cell')}>From others</th>
                  <th className={cn(TH, 'hidden text-right lg:table-cell')}>Keeps</th>
                  <th className={cn(TH, 'hidden text-right md:table-cell')}>Earned</th>
                  <th className={cn(TH, 'hidden text-right sm:table-cell')}>Last block</th>
                  <th className={cn(TH, 'w-10')}>
                    <span className="sr-only">Star</span>
                  </th>
                </>
              }
            >
              {shown.map((v) => {
                const p = read.by.get(v.address.toLowerCase())
                const pool = poolOf.get(v.address.toLowerCase())
                const share = total && v.status === 'active' ? Number(v.weight) / total : 0
                return (
                  <tr
                    key={v.address}
                    data-row={`/address/${v.address}`}
                    onPointerEnter={() => setAt(v.address)}
                    onPointerLeave={() => setAt(null)}
                    className={cn('border-b border-foreground/[0.07] transition-colors last:border-b-0', at === v.address && 'bg-foreground/[0.03]')}
                  >
                    <td className={cn(TD, 'py-3')}>
                      <AddressLink address={v.address} avatar />
                      <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                        {v.slashed ? <Pill tone="ask">Punished</Pill> : <Pill tone={v.status === 'active' ? 'muted' : 'warn'}>{WORDS[v.status] ?? v.status}</Pill>}
                        <span className="num hidden sm:inline">{v.exit_epoch != null ? `leaves in epoch ${v.exit_epoch.toLocaleString('en-US')}` : v.activation_epoch ? `since epoch ${v.activation_epoch.toLocaleString('en-US')}` : 'since the start'}</span>
                      </span>
                    </td>
                    <td className={cn(TD, 'w-36 text-right')}>
                      <span className="font-medium">{fmtNum(v.weight, 0)}</span>
                      <Meter value={share} className="mt-1.5" />
                    </td>
                    <td className={cn(TD, 'hidden text-right lg:table-cell')}>{fmtNum(v.effective_stake, 0)}</td>
                    <td className={cn(TD, 'hidden text-right md:table-cell')}>
                      {fmtNum(v.delegated, 0)}
                      {pool && <span className="block text-xs text-muted-foreground">{pool.delegators} {pool.delegators === 1 ? 'person' : 'people'}</span>}
                    </td>
                    <td className={cn(TD, 'hidden text-right lg:table-cell')} title="The part of its delegators’ rewards it keeps">
                      {pool ? `${(pool.commission_bps / 100).toFixed(pool.commission_bps % 100 ? 2 : 0)}%` : <span className="text-muted-foreground">–</span>}
                      {pool?.next_commission_bps != null && pool.next_commission_bps !== pool.commission_bps && <span className="block text-xs text-warn">{(pool.next_commission_bps / 100).toFixed(0)}% next epoch</span>}
                    </td>
                    <td className={cn(TD, 'hidden text-right md:table-cell')}>{fmtNum(v.earned, 4)}</td>
                    <td className={cn(TD, 'hidden text-right sm:table-cell')}>
                      {p && p.last >= 0 ? <BlockLink height={p.last} /> : <span className="text-muted-foreground">none here</span>}
                      {!!p?.made && <span className="block text-xs text-muted-foreground">{p.made} of the last {read.headers.length}</span>}
                    </td>
                    <td className={cn(TD, 'pl-0')}>
                      <StarButton kind="address" id={v.address} label="Validator" compact />
                    </td>
                  </tr>
                )
              })}
            </Table>
          )}
        </>
      )}
    </Panel>
  )
}
