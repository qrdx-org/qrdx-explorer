'use client'

import { LoadingState } from '@/components/explorer/common'
import { useRouteSegment } from '@/components/explorer/route-segment'
import { WRAP } from '@/components/motion'
import { cn } from '@/lib/utils'
import { AddressView } from './AddressView'

export function AddressRoute() {
  const address = useRouteSegment('/address/')
  if (!address)
    return (
      <div className={cn(WRAP, 'py-10')}>
        <LoadingState label="Reading the address" />
      </div>
    )
  // A new address is a new page: no state carries over from the last one.
  return <AddressView key={address} address={address} />
}
