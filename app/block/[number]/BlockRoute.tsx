'use client'

import { LoadingState } from '@/components/explorer/common'
import { useRouteSegment } from '@/components/explorer/route-segment'
import { WRAP } from '@/components/motion'
import { cn } from '@/lib/utils'
import { BlockView } from './BlockView'

export function BlockRoute() {
  const number = useRouteSegment('/block/')
  if (!number)
    return (
      <div className={cn(WRAP, 'py-10')}>
        <LoadingState label="Reading the block" />
      </div>
    )
  return <BlockView number={number} />
}
