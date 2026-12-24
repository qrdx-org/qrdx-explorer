'use client'

import Link from 'next/link'
import { INK } from '@/components/explorer/common'
import { Panel } from '@/components/explorer/ui'
import { Nothing, Shimmer } from '@/components/motion'
import type { Nft } from '@/lib/qrdx/nfts'
import { NftCard } from './NftMedia'

export const GALLERY = 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5'

/** The NFTs an account owns, by collection. */
export function AccountNfts({ nfts }: { nfts: Nft[] | null }) {
  if (!nfts)
    return (
      <div className={GALLERY}>
        {Array.from({ length: 5 }, (_, i) => (
          <Shimmer key={i} className="aspect-[4/5] w-full rounded-xl" />
        ))}
      </div>
    )
  if (!nfts.length)
    return (
      <Panel>
        <Nothing title="No NFTs">This account owns none.</Nothing>
      </Panel>
    )
  const groups = new Map<string, Nft[]>()
  for (const n of nfts) groups.set(n.collection, [...(groups.get(n.collection) ?? []), n])
  return (
    <div className="space-y-10">
      {[...groups.entries()].map(([collection, list]) => (
        <section key={collection}>
          <h2 className="mb-4 flex items-baseline gap-2 text-[15px] font-medium tracking-tight">
            <Link href={`/address/${collection}`} className={INK}>
              {list[0].collection_name ?? 'Collection'}
            </Link>
            <span className="num text-[13px] font-normal text-muted-foreground">{list.length}</span>
          </h2>
          <div className={GALLERY}>
            {list.map((n) => (
              <NftCard key={n.token_id} nft={n} collectionName={n.collection_name ?? ''} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
