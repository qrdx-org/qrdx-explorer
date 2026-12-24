'use client'

import { useState } from 'react'
import { AddressLink } from '@/components/explorer/common'
import { Panel, fmtCompact } from '@/components/explorer/ui'
import { Nothing, Segment, Shimmer } from '@/components/motion'
import { Tally } from './Tally'

type Vote = 'yes' | 'none' | 'no'

/** The committee, and what a vote of theirs would come to. The buttons only try it out; nothing is sent. */
export function TryVote({ committee, display, need }: { committee: [string, string][] | null; display: (a: string) => string; need: number }) {
  const [votes, setVotes] = useState<Record<string, Vote>>({})
  if (!committee) return <Shimmer className="h-64 w-full rounded-xl" />
  const total = committee.reduce((s, [, w]) => s + Number(w), 0)
  const sum = (v: Vote) => (total ? committee.reduce((s, [a, w]) => s + (votes[a] === v ? Number(w) : 0), 0) / total : 0)
  const yes = sum('yes')
  const no = sum('no')
  const cast = Object.values(votes).some((v) => v !== 'none')
  const lost = 1 - no < need
  return (
    <Panel title="Who decides" right={`${committee.length} validator${committee.length === 1 ? '' : 's'}`}>
      {!committee.length ? (
        <Nothing title="No one yet" />
      ) : (
        <>
          <div className="border-b px-4 pb-4 pt-3 sm:px-5">
            <div className="flex items-baseline justify-between gap-4 text-[13px]">
              <span className="font-medium">{!cast ? 'Try a vote' : yes >= need ? 'It would pass' : lost ? 'It would be rejected' : 'Not decided yet'}</span>
              <span className="num text-xs text-muted-foreground">{cast ? `${(yes * 100).toFixed(1)}% yes, ${(need * 100).toFixed(1)}% needed` : 'nothing here is sent'}</span>
            </div>
            <Tally yes={yes} no={no} need={need} className="mt-1" />
          </div>
          {committee.map(([a, w]) => (
            <div key={a} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-foreground/[0.07] px-4 py-3 text-[13px] last:border-b-0 sm:px-5">
              <span className="min-w-0 flex-1">
                <AddressLink address={display(a)} avatar />
                <span className="num mt-0.5 block text-xs text-muted-foreground">
                  {total ? ((Number(w) / total) * 100).toFixed(1) : 0}% of the vote, from {fmtCompact(w)} QRDX
                </span>
              </span>
              <Segment<Vote>
                label={`Try a vote for ${display(a)}`}
                size="xs"
                value={votes[a] ?? 'none'}
                onChange={(v) => setVotes((x) => ({ ...x, [a]: v }))}
                options={[
                  { value: 'yes', label: 'Yes' },
                  { value: 'none', label: 'Not yet' },
                  { value: 'no', label: 'No' },
                ]}
              />
            </div>
          ))}
        </>
      )}
    </Panel>
  )
}
