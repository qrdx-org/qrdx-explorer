'use client'

import { opLabel } from '@/lib/ops'
import type { IndexedTx } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'
import { TimeAgo, TxLink } from './common'
import { Story } from './Story'
import { TxGlyph } from './TxGlyph'

/** Transactions as sentences, two lines each. `fresh` lights the newest as it arrives. */
export function TxRows({ txs, fresh = false, who = true }: { txs: IndexedTx[]; fresh?: boolean; who?: boolean }) {
  return (
    <>
      {txs.map((t, i) => (
        <div key={`${t.tx_hash}:${t.position}`} data-row={`/tx/${t.tx_hash}`} className={cn('flex min-h-[52px] items-center gap-3 border-b border-foreground/[0.07] px-4 py-1.5 text-[13px] transition-colors last:border-b-0 sm:px-5', i === 0 && fresh && 'flash-in')}>
          <TxGlyph tx={t} />
          <span className="min-w-0 flex-1">
            <Story tx={t} who={who} className="line-clamp-2 leading-snug sm:line-clamp-1" />
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
              {opLabel(t)}
              {t.status === 'failed' && <span className="text-ask"> · failed</span>} · <TxLink hash={t.tx_hash} />
            </span>
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">
            <TimeAgo timestamp={t.timestamp} />
          </span>
        </div>
      ))}
    </>
  )
}
