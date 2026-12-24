'use client'

import { useMemo, useState } from 'react'
import { Nothing } from '@/components/motion'
import { isOracleVote, type IndexedTx } from '@/lib/qrdx/indexed'
import { useActivity } from './activity'
import { RowsLoading } from './common'
import { TxRows } from './TxRows'

/** What people just did, newest on top. The list holds still while the pointer is on it. */
export function LiveTransactions({ limit = 8 }: { limit?: number }) {
  const { txs, busy } = useActivity()
  const [held, setHeld] = useState<IndexedTx[] | null>(null)
  const latest = useMemo(() => txs.filter((t) => !isOracleVote(t)).slice(0, limit), [txs, limit])
  const shown = held ?? latest
  if (!txs.length) return <RowsLoading rows={limit} />
  if (!shown.length && !busy) return <Nothing title="Quiet at the moment">Only validators’ price votes lately. The next payment or trade shows here within a second.</Nothing>
  return (
    <div onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(latest)} onPointerLeave={() => setHeld(null)}>
      <TxRows txs={shown} fresh={!held} />
    </div>
  )
}
