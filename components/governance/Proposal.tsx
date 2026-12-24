'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Link2 } from 'lucide-react'
import { AddressLink, BlockLink } from '@/components/explorer/common'
import { Pill, fmtCompact, fmtNum, type Tone } from '@/components/explorer/ui'
import { Collapse } from '@/components/motion'
import type { Proposal } from '@/lib/qrdx/consensus'
import { cn } from '@/lib/utils'
import { Tally } from './Tally'

const ACTIONS: Record<string, string> = {
  system_spend: 'Spend from the treasury',
  freeze_master: 'End the master key now',
  approve_fork: 'Approve an upgrade',
  list_market: 'List a perpetual market',
  delist_market: 'Close a perpetual market',
  bridge_mint_pause: 'Pause or resume the bridge',
  declare_quantum_emergency: 'Declare a quantum emergency',
}
const STATUS: Record<string, { words: string; tone: Tone }> = {
  voting: { words: 'Voting', tone: 'solid' },
  passed: { words: 'Passed, waiting', tone: 'warn' },
  executed: { words: 'Done', tone: 'bid' },
  rejected: { words: 'Rejected', tone: 'ask' },
  vetoed: { words: 'Vetoed', tone: 'ask' },
  expired: { words: 'Ran out of time', tone: 'muted' },
}
const plain = (k: string) => k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ')

/** One proposal: what it would do, how the vote stands, and what is left to happen. /governance#proposal-12 opens it. */
export function ProposalCard({ proposal: x, head, inBlocks, display, vetoAt }: { proposal: Proposal; head: number; inBlocks: (blocks: number) => string; display: (address: string) => string; vetoAt: number }) {
  const anchor = `proposal-${x.id}`
  // Proposals load in the browser, so the hash can be read up front.
  const [open, setOpen] = useState(() => typeof location !== 'undefined' && location.hash === `#${anchor}`)
  const [copied, setCopied] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (location.hash === `#${anchor}`) row.current?.scrollIntoView({ block: 'start' })
  }, [anchor])
  const copyLink = () => {
    void navigator.clipboard?.writeText(`${location.origin}${location.pathname}#${anchor}`)
    history.replaceState(null, '', `#${anchor}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  const total = Number(x.total_weight) || 0
  const yes = total ? Number(x.yes) / total : 0
  const no = total ? Number(x.no) / total : 0
  const need = x.threshold_bps / 10_000
  const veto = Number(x.veto_total)
  const next =
    x.status === 'voting'
      ? { words: 'Voting ends', at: x.voting_ends }
      : x.status === 'passed' && x.timelock_ends != null
        ? head < x.timelock_ends
          ? { words: 'Can be vetoed for', at: x.timelock_ends }
          : { words: 'Must be carried out within', at: x.execute_by ?? 0 }
        : null
  const s = STATUS[x.status] ?? { words: plain(x.status), tone: 'muted' as Tone }
  return (
    <div ref={row} id={anchor} className="scroll-mt-20 border-b border-foreground/[0.07] last:border-b-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="grid w-full gap-x-6 gap-y-3 px-4 py-4 text-left transition-colors hover:bg-foreground/[0.03] sm:grid-cols-[minmax(0,1fr)_260px_16px] sm:items-center sm:px-5">
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="num text-xs text-muted-foreground">#{x.id}</span>
            <span className="text-[15px] font-medium tracking-tight">{ACTIONS[x.action] ?? plain(x.action)}</span>
            <Pill tone={s.tone}>{s.words}</Pill>
          </span>
          {x.memo && <span className="mt-1 block truncate text-[13px] text-muted-foreground">{x.memo}</span>}
          {next && head >= 0 && (
            <span className="num mt-1 block text-xs text-muted-foreground">
              {next.words} {next.at > head ? `${x.status === 'voting' ? 'in ' : ''}${inBlocks(next.at - head)}` : 'now'}
            </span>
          )}
        </span>
        <span>
          <Tally yes={yes} no={no} need={need} />
          <span className="num mt-2 flex justify-between text-[11px] text-muted-foreground">
            <span>{(yes * 100).toFixed(1)}% yes</span>
            {veto > 0 ? <span className="text-warn">{fmtCompact(veto)} QRDX against</span> : no > 0 ? <span>{(no * 100).toFixed(1)}% no</span> : <span>needs {(need * 100).toFixed(1)}%</span>}
          </span>
        </span>
        <ChevronDown className={cn('hidden h-4 w-4 text-muted-foreground transition-transform duration-300 sm:block', open && 'rotate-180')} />
      </button>
      <Collapse open={open}>
        <div className="grid gap-x-10 gap-y-6 border-t border-foreground/[0.07] bg-foreground/[0.015] px-4 py-5 text-[13px] sm:px-5 md:grid-cols-2">
          <div>
            <Head
              right={
                <button type="button" onClick={copyLink} className="press inline-flex items-center gap-1 normal-case tracking-normal hover:text-foreground">
                  <Link2 className="h-3 w-3" /> {copied ? 'Copied' : 'Copy link'}
                </button>
              }
            >
              What it does
            </Head>
            {Object.entries(x.params).map(([k, v]) => (
              <Line key={k} k={plain(k)}>
                {typeof v === 'string' && /^0x/.test(v) ? <AddressLink address={v} /> : <span className="break-all">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>}
              </Line>
            ))}
            <Line k="Proposed by">
              <AddressLink address={display(x.proposer)} />
            </Line>
            <Line k="Made in">
              <BlockLink height={x.created_at} />
            </Line>
            <Line k="Voting ends at">
              <BlockLink height={x.voting_ends} />
            </Line>
            {x.passed_at != null && (
              <Line k="Passed in">
                <BlockLink height={x.passed_at} />
              </Line>
            )}
            {x.timelock_ends != null && (
              <Line k="Veto ends at">
                <BlockLink height={x.timelock_ends} />
              </Line>
            )}
            {x.execute_by != null && (
              <Line k="To be done by">
                <BlockLink height={x.execute_by} />
              </Line>
            )}
            {x.resolved_at != null && (
              <Line k="Settled in">
                <BlockLink height={x.resolved_at} />
              </Line>
            )}
          </div>
          <div>
            <Head right={`${Object.keys(x.votes).length} of ${Object.keys(x.weights).length} voted`}>Who voted</Head>
            {Object.entries(x.weights)
              .sort((a, b) => Number(b[1]) - Number(a[1]))
              .map(([a, w]) => (
                <Line key={a} k={<AddressLink address={display(a)} />}>
                  <span className="text-muted-foreground">{fmtCompact(w)}</span> <span className={cn('ml-2 inline-block w-14', x.votes[a] === 'yes' ? 'text-bid' : x.votes[a] === 'no' ? 'text-ask' : 'text-muted-foreground')}>{x.votes[a] ? plain(x.votes[a]) : 'Not yet'}</span>
                </Line>
              ))}
            {Object.keys(x.vetoes).length > 0 && (
              <div className="mt-6">
                <Head right={vetoAt ? `stopped at ${fmtCompact(vetoAt)}` : undefined}>QRDX locked against it</Head>
                {Object.entries(x.vetoes).map(([a, v]) => (
                  <Line key={a} k={<AddressLink address={a} />}>
                    {fmtNum(v, 4)}
                  </Line>
                ))}
              </div>
            )}
          </div>
        </div>
      </Collapse>
    </div>
  )
}

const Head = ({ children, right }: { children: ReactNode; right?: ReactNode }) => (
  <p className="mb-2 flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">
    {children} <span>{right}</span>
  </p>
)
const Line = ({ k, children }: { k: ReactNode; children: ReactNode }) => (
  <div className="num flex items-start justify-between gap-4 border-t border-foreground/[0.07] py-2">
    <span className="shrink-0 text-muted-foreground">{k}</span>
    <span className="min-w-0 text-right">{children}</span>
  </div>
)
