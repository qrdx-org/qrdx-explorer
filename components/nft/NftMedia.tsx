'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ImageOff } from 'lucide-react'
import { Asset } from '@/components/explorer/Story'
import { fmtNum } from '@/components/explorer/ui'
import type { Listing } from '@/lib/qrdx/nft-activity'
import { directImage, loadMetadata, resolveUri, type Nft, type NftMetadata } from '@/lib/qrdx/nfts'
import { cn } from '@/lib/utils'

/** An NFT's or collection's metadata: undefined while loading, null when there is none. */
export function useNftMetadata(uri: string | null | undefined): NftMetadata | null | undefined {
  const [state, setState] = useState<{ uri: string | null | undefined; meta: NftMetadata | null } | null>(null)
  useEffect(() => {
    let live = true
    loadMetadata(uri).then((meta) => live && setState({ uri, meta }))
    return () => {
      live = false
    }
  }, [uri])
  return state && state.uri === uri ? state.meta : undefined
}

export interface Trait {
  type: string
  value: string
}

export const traitsOf = (m: NftMetadata | null | undefined): Trait[] => (Array.isArray(m?.attributes) ? m.attributes : []).filter((a) => a?.value != null && a.value !== '').map((a) => ({ type: a.trait_type ?? 'Trait', value: String(a.value) }))

/** The metadata of many NFTs, by token id, as it arrives. */
export function useMetadataOf(nfts: Nft[] | null): Map<string, NftMetadata | null> {
  const [got, setGot] = useState<Map<string, NftMetadata | null>>(new Map())
  const key = (nfts ?? []).map((n) => n.token_id).join()
  useEffect(() => {
    if (!nfts?.length) return
    let live = true
    void Promise.all(nfts.map(async (n) => [n.token_id, await loadMetadata(n.uri)] as const)).then((all) => live && setGot(new Map(all)))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return got
}

/** How many of a collection carry each trait. */
export function useTraitCounts(metas: Map<string, NftMetadata | null>): Map<string, Map<string, number>> {
  return useMemo(() => {
    const out = new Map<string, Map<string, number>>()
    for (const m of metas.values())
      for (const t of traitsOf(m)) {
        const values = out.get(t.type) ?? new Map<string, number>()
        values.set(t.value, (values.get(t.value) ?? 0) + 1)
        out.set(t.type, values)
      }
    return out
  }, [metas])
}

export function NftImage({ uri, name, className }: { uri: string | null | undefined; name: string; className?: string }) {
  const meta = useNftMetadata(uri)
  const src = directImage(uri) ?? resolveUri(meta?.image)
  const [broken, setBroken] = useState<string | null>(null)
  if (src && broken !== src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={meta?.name ?? name} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(src)} className={cn('aspect-square w-full bg-muted object-cover', className)} />
  return (
    <div className={cn('flex aspect-square w-full items-center justify-center bg-foreground/[0.05] text-muted-foreground', className)} aria-label={name}>
      {meta === undefined && uri ? <span className="shimmer h-full w-full" /> : src ? <ImageOff className="h-5 w-5" /> : <span className="text-lg font-medium uppercase">{name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2) || '#'}</span>}
    </div>
  )
}

export function Price({ listing, className }: { listing: Pick<Listing, 'price' | 'currency'>; className?: string }) {
  return (
    <span className={cn('num whitespace-nowrap', className)}>
      {fmtNum(listing.price, 4)} <Asset id={listing.currency} />
    </span>
  )
}

/** One NFT in a gallery: its picture, its name, and its price while it is for sale. */
export function NftCard({ nft, collectionName, listing, className }: { nft: Nft; collectionName: string; listing?: Listing; className?: string }) {
  const meta = useNftMetadata(nft.uri)
  const name = nft.name || meta?.name || `${collectionName} #${nft.token_id}`
  return (
    <Link href={`/address/${nft.collection}?nft=${nft.token_id}`} scroll={false} className={cn('group block overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/35', className)}>
      <span className="block overflow-hidden">
        <NftImage uri={nft.uri} name={name} className="transition-transform duration-700 ease-out-expo group-hover:scale-[1.04]" />
      </span>
      <span className="block px-3 py-2.5">
        <span className="block truncate text-[13px] font-medium tracking-tight">{name}</span>
        <span className="num mt-0.5 flex justify-between gap-2 text-[11px] text-muted-foreground">
          <span>#{nft.token_id}</span>
          {listing && (
            <span className="font-medium text-foreground">
              {fmtNum(listing.price, 4)} {listing.currency === 'QRDX' ? 'QRDX' : ''}
            </span>
          )}
        </span>
      </span>
    </Link>
  )
}
