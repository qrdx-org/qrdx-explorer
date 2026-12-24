'use client'

import { LoadingState } from '@/components/explorer/common'
import { useRouteSegment } from '@/components/explorer/route-segment'
import { WRAP } from '@/components/motion'
import { TxPage } from '@/components/tx/TxPage'
import { cn } from '@/lib/utils'

export function TransactionRoute() {
  const hash = useRouteSegment('/tx/')
  if (!hash)
    return (
      <div className={cn(WRAP, 'py-10')}>
        <LoadingState label="Finding the transaction" />
      </div>
    )
  // Another transaction is another page: no state carries over.
  return <TxPage key={hash} hash={hash} />
}
