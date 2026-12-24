'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { AddressLink, INK } from '@/components/explorer/common'
import { useAsync, usePolled } from '@/components/explorer/hooks'
import { Meter, Panel, Pill } from '@/components/explorer/ui'
import { Nothing, PageHeader, PillButton, Segment, Shimmer, spotlight, Stats, WRAP } from '@/components/motion'
import { GALLERY } from '@/components/nft/AccountNfts'
import { NftEvents } from '@/components/nft/NftEvents'
import { NftCard, NftImage, Price, useNftMetadata } from '@/components/nft/NftMedia'
import { tradeLink } from '@/lib/qrdx/indexed'
import { getMarketEvents, listingsOf, type Listing, type NftEvent } from '@/lib/qrdx/nft-activity'
import { getCollectionPage, getNft, getNftCollections, type Nft, type NftCollection } from '@/lib/qrdx/nfts'
import { cn } from '@/lib/utils'

type Sort = 'size' | 'new' | 'name'

/** Every collection on the chain, what is for sale in them, and the newest listings and sales. */
export default function NftsPage() {
  const data = usePolled(() => getNftCollections(), 30_000)
  const events = usePolled(() => getMarketEvents(), 30_000)
  const [text, setText] = useState('')
  const [sort, setSort] = useState<Sort>('size')
  const all = data.data
  const q = text.trim().toLowerCase()
  const shown = useMemo(
    () =>
      (all ?? [])
        .filter((c) => !q || `${c.name} ${c.symbol} ${c.collection}`.toLowerCase().includes(q))
        .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'new' ? b.created_height - a.created_height : b.supply - a.supply || b.created_height - a.created_height)),
    [all, q, sort]
  )
  const onSale = useOnSale(events.data)
  const names = useMemo(() => new Map((all ?? []).map((c) => [c.collection.toLowerCase(), c.name])), [all])
  const items = (all ?? []).reduce((s, c) => s + c.supply, 0)
  const sold = (events.data ?? []).filter((e) => e.kind === 'sale').length
  const link = tradeLink('/nfts')

  return (
    <div>
      <PageHeader
        eyebrow="NFTs"
        title={[{ text: 'One of' }, { text: 'one', serif: true }]}
        text="Collections kept by the chain itself. Only a collection’s own maker can add to it, so whatever is in one belongs there."
        actions={
          link && (
            <PillButton arrow onClick={() => window.open(link, '_blank', 'noopener')}>
              Buy, sell or make
            </PillButton>
          )
        }
      >
        <Stats
          items={[
            { label: 'Collections', value: all ? all.length.toLocaleString('en-US') : '…', sub: all ? `${all.filter((c) => c.mint_authority).length} can still grow` : 'reading' },
            { label: 'NFTs', value: all ? items.toLocaleString('en-US') : '…', sub: 'made and not burned' },
            { label: 'For sale', value: onSale ? onSale.length.toLocaleString('en-US') : events.data ? '…' : events.loading ? '…' : '–', sub: 'on the QRDX NFT market' },
            { label: 'Sold', value: events.data ? sold.toLocaleString('en-US') : events.loading ? '…' : '–', sub: 'since the market opened' },
          ]}
        />
      </PageHeader>
      <div className={cn(WRAP, 'space-y-10 py-8')}>
        <section className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <label className="field flex h-10 w-full items-center gap-2.5 rounded-full px-4 sm:w-72">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, symbol or address" aria-label="Find a collection" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
            </label>
            <Segment<Sort>
              label="Order"
              value={sort}
              onChange={setSort}
              options={[
                { value: 'size', label: 'Largest' },
                { value: 'new', label: 'Newest' },
                { value: 'name', label: 'Name' },
              ]}
            />
          </div>
          {!all ? (
            data.error ? (
              <Panel>
                <Nothing title="Could not be read">{data.error}</Nothing>
              </Panel>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <Shimmer key={i} className="aspect-[4/3.7] rounded-xl" />
                ))}
              </div>
            )
          ) : !shown.length ? (
            <Panel>
              <Nothing title={all.length ? 'None like that' : 'No collections yet'}>{all.length ? null : 'The first one made on this network shows here.'}</Nothing>
            </Panel>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((c) => (
                <CollectionCard key={c.collection} c={c} listed={onSale?.filter((x) => x.nft.collection.toLowerCase() === c.collection.toLowerCase())} />
              ))}
            </div>
          )}
        </section>

        {!!onSale?.length && (
          <section>
            <h2 className="mb-4 text-lg font-medium tracking-tight">For sale now</h2>
            <div className={GALLERY}>
              {onSale.slice(0, 10).map(({ nft, listing }) => (
                <NftCard key={`${nft.collection}:${nft.token_id}`} nft={nft} listing={listing} collectionName={names.get(nft.collection.toLowerCase()) ?? nft.collection_name ?? ''} />
              ))}
            </div>
          </section>
        )}

        {(events.data?.length ?? 0) > 0 && (
          <Panel title="On the market lately" right="Newest first">
            <NftEvents
              events={events.data!.slice(0, 12)}
              subject={(e) => (
                <Link href={`/address/${e.collection}?nft=${e.tokenId}`} className={cn(INK, 'font-medium text-foreground')}>
                  {names.get(e.collection.toLowerCase()) ?? 'an NFT'} #{e.tokenId}
                </Link>
              )}
            />
          </Panel>
        )}
      </div>
    </div>
  )
}

/** What can be bought now: the listings still standing, checked against who owns each NFT. Null while it is worked out. */
function useOnSale(events: NftEvent[] | null): { nft: Nft; listing: Listing }[] | null {
  const [out, setOut] = useState<{ nft: Nft; listing: Listing }[] | null>(null)
  useEffect(() => {
    if (!events) return
    let live = true
    const byCollection = new Map<string, NftEvent[]>()
    for (const e of events) byCollection.set(e.collection.toLowerCase(), [...(byCollection.get(e.collection.toLowerCase()) ?? []), e])
    void Promise.all(
      [...byCollection].map(async ([collection, mine]) => {
        // Newest first: the first event of an NFT is its last one.
        const last = new Map<string, NftEvent>()
        for (const e of mine) if (!last.has(e.tokenId)) last.set(e.tokenId, e)
        const listed = [...last.values()].filter((e) => e.kind === 'list').slice(0, 30)
        const nfts = (await Promise.all(listed.map((e) => getNft(collection, e.tokenId)))).filter((n): n is Nft => !!n)
        const standing = listingsOf(mine, nfts)
        return nfts.flatMap((nft) => (standing.has(nft.token_id) ? [{ nft, listing: standing.get(nft.token_id)! }] : []))
      })
    ).then((l) => live && setOut(l.flat()), () => undefined)
    return () => {
      live = false
    }
  }, [events])
  return out
}

/** A collection by its first few members; the largest is the one pointed at. */
function CollectionCard({ c, listed }: { c: NftCollection; listed?: { nft: Nft; listing: Listing }[] }) {
  const meta = useNftMetadata(c.uri)
  const first = useAsync(() => getCollectionPage(c.collection, 1, 5), [c.collection])
  const [at, setAt] = useState(0)
  const members = first.data ?? []
  const big = members[at]
  const name = meta?.name ?? c.name
  // The lowest price asked, when all of them are in one currency.
  const currencies = new Set((listed ?? []).map((l) => l.listing.currency))
  const floor = currencies.size === 1 ? listed!.reduce((m, l) => (Number(l.listing.price) < Number(m.listing.price) ? l : m)).listing : null
  return (
    <div data-row={`/address/${c.collection}`} onPointerMove={spotlight} className="spot group flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/35">
      <div className="grid grid-cols-[minmax(0,1fr)_25%] gap-px bg-border" onPointerLeave={() => setAt(0)}>
        <div className="relative overflow-hidden bg-card">
          {first.loading ? <Shimmer className="aspect-square w-full" /> : <NftImage key={big?.token_id ?? 'cover'} uri={big?.uri ?? c.uri} name={big?.name || name} className="swap-in" />}
          {big && <span className="num absolute bottom-2 left-2 rounded-full bg-background/80 px-2 py-0.5 text-[11px] backdrop-blur">#{big.token_id}</span>}
        </div>
        <div className="grid grid-rows-4 gap-px">
          {[1, 2, 3, 4].map((i) => (
            <span key={i} onPointerEnter={() => members[i] && setAt(i)} className="relative block overflow-hidden bg-card">
              {members[i] && <NftImage uri={members[i].uri} name={members[i].name || `#${members[i].token_id}`} className={cn('absolute inset-0 aspect-auto h-full transition-opacity duration-300', at === i && 'opacity-50')} />}
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/address/${c.collection}`} className="block truncate text-[15px] font-medium tracking-tight">
              {name}
            </Link>
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
              by <AddressLink address={c.creator} className="align-baseline" />
            </span>
          </div>
          {c.non_transferable && <Pill title="Each stays with whoever it was made for">Not for trade</Pill>}
        </div>
        <div className="num mt-auto text-xs text-muted-foreground">
          <div className="flex justify-between gap-3">
            <span>
              <span className="font-medium text-foreground">{c.supply.toLocaleString('en-US')}</span> {c.max_supply ? `of ${c.max_supply.toLocaleString('en-US')}` : 'made'}
            </span>
            {floor ? (
              <span>
                from <Price listing={floor} className="font-medium text-foreground" />
              </span>
            ) : listed?.length ? (
              <span>{listed.length} for sale</span>
            ) : null}
          </div>
          {!!c.max_supply && <Meter value={c.minted / c.max_supply} className="mt-2" />}
        </div>
      </div>
    </div>
  )
}
