'use client'

import { useEffect, useState } from 'react'
import { getAddressBalance } from '@/lib/qrdx'

/** QRDX balances by address, a few read at a time: undefined while it is being read, null when it could not be. */
export function useBalances(addresses: string[]): Record<string, string | null | undefined> {
  const [got, setGot] = useState<Record<string, string | null>>({})
  const key = addresses.join()
  useEffect(() => {
    let live = true
    const list = key ? key.split(',') : []
    let next = 0
    void Promise.all(
      Array.from({ length: Math.min(6, list.length) }, async () => {
        while (live && next < list.length) {
          const a = list[next++]
          const b = await getAddressBalance(a).catch(() => null)
          if (live) setGot((g) => ({ ...g, [a]: b }))
        }
      })
    )
    return () => {
      live = false
    }
  }, [key])
  return got
}
