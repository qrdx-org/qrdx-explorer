'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ChevronDown, Search, X } from 'lucide-react'
import { AddressLink, BlockLink, CopyButton, INK, StarButton } from '@/components/explorer/common'
import { useAsync } from '@/components/explorer/hooks'
import { ShareAddress } from '@/components/explorer/Share'
import { useTab } from '@/components/explorer/useTab'
import { useTitle } from '@/components/explorer/useTitle'
import { Meter, Panel, Pill, Row } from '@/components/explorer/ui'
import { LineTabs, Menu, MenuItem, Nothing, PageHeader, PillButton, Segment, Shimmer, Stats, WRAP } from '@/components/motion'
import { remember } from '@/lib/kept'
import { accountId } from '@/lib/qrdx/account-id'
import { tradeLink } from '@/lib/qrdx/indexed'
import { getMarketEvents, getNftOps, listingsOf } from '@/lib/qrdx/nft-activity'
import { getCollectionPage, resolveUri, type Nft, type NftCollection } from '@/lib/qrdx/nfts'
import { cn } from '@/lib/utils'
import { GALLERY } from './AccountNfts'
import { NftEvents } from './NftEvents'
import { NftCard, NftImage, Price, traitsOf, useMetadataOf, useNftMetadata, useTraitCounts } from './NftMedia'
import { NftView } from './NftView'

const PAGE = 60
type Sort = 'id' | 'price' | 'new'

/**
 * A native NFT collection (its address is also an ERC-721 in the EVM): its members with their traits and
 * prices, who holds them, what happened, and its rules. ?nft=ID opens one.
 */
export function CollectionView({ collection }: { collection: NftCollection }) {
  const c = collection
  const param = useSearchParams().get('nft')
  const meta = useNftMetadata(c.uri)
  const [tab, setTab] = useTab<'items' | 'activity' | 'about'>(['items', 'activity', 'about'])
  const [items, setItems] = useState<Nft[] | null>(null)
  const [read, setRead] = useState(0)
  const [busy, setBusy] = useState(false)
  const name = meta?.name ?? c.name

  const more = async (from: number) => {
    setBusy(true)
    const page = await getCollectionPage(c.collection, from + 1, Math.min(PAGE, Math.max(0, c.minted - from)))
    setItems((prev) => [...(from ? (prev ?? []) : []), ...page])
    setRead(Math.min(c.minted, from + PAGE))
    setBusy(false)
  }
  useEffect(() => {
    void more(0)
  }, [c.collection]) // eslint-disable-line react-hooks/exhaustive-deps

  const market = useAsync(() => getMarketEvents(c.collection).catch(() => []), [c.collection])
  const ops = useAsync(() => getNftOps(c.mint_authority ?? c.creator, c.collection).catch(() => []), [c.collection])
  const events = useMemo(() => (market.data && ops.data ? [...market.data, ...ops.data].sort((a, b) => b.height - a.height) : null), [market.data, ops.data])
  const listings = useMemo(() => listingsOf(market.data ?? [], items ?? []), [market.data, items])
  const sales = (market.data ?? []).filter((e) => e.kind === 'sale')
  const floor = [...listings.values()].filter((l) => l.currency === 'QRDX').sort((a, b) => Number(a.price) - Number(b.price))[0]

  const metas = useMetadataOf(items)
  const traits = useTraitCounts(metas)
  const [want, setWant] = useState<Record<string, string>>({})
  const [text, setText] = useState('')
  const [sort, setSort] = useState<Sort>('id')
  const [forSale, setForSale] = useState(false)
  const shown = useMemo(() => {
    const q = text.trim().toLowerCase().replace(/^#/, '')
    const list = (items ?? []).filter((n) => {
      if (forSale && !listings.has(n.token_id)) return false
      const m = metas.get(n.token_id)
      if (q && n.token_id !== q && !`${n.name} ${m?.name ?? ''}`.toLowerCase().includes(q)) return false
      const mine = traitsOf(m)
      return Object.entries(want).every(([type, value]) => mine.some((t) => t.type === type && t.value === value))
    })
    const price = (n: Nft) => Number(listings.get(n.token_id)?.price ?? Infinity)
    if (sort === 'price') list.sort((a, b) => price(a) - price(b) || Number(a.token_id) - Number(b.token_id))
    if (sort === 'new') list.sort((a, b) => b.minted_height - a.minted_height || Number(b.token_id) - Number(a.token_id))
    return list
  }, [items, metas, want, text, sort, forSale, listings])

  const holders = useMemo(() => {
    const m = new Map<string, { owner: string; n: number }>()
    for (const i of items ?? []) {
      const k = accountId(i.owner)
      m.set(k, { owner: i.owner, n: (m.get(k)?.n ?? 0) + 1 })
    }
    return [...m.values()].sort((a, b) => b.n - a.n)
  }, [items])

  const single = param && /^\d+$/.test(param) ? param : null
  useTitle(single ? null : name)
  useEffect(() => remember({ kind: 'address', id: c.collection, label: name }), [c.collection, name])
  if (single) return <NftView collection={c} tokenId={single} items={items} metas={metas} traits={traits} events={events} listing={listings.get(single)} />

  const site = resolveUri(meta?.external_url)
  const all = read >= c.minted
  const trade = tradeLink(`/nfts/${c.collection}`)
  const filtered = forSale || !!text || Object.keys(want).length > 0

  return (
    <>
      <PageHeader
        back={{ href: '/nfts', label: 'NFTs' }}
        badge={<NftImage uri={c.uri} name={c.name} className="h-14 w-14 rounded-xl border" />}
        title={[{ text: name }]}
        under={
          <div className="space-y-3">
            <p className="flex items-start gap-1.5 font-mono text-xs leading-relaxed text-muted-foreground">
              <span className="break-all">{c.collection}</span>
              <CopyButton value={c.collection} label="Copy address" />
            </p>
            <p className="flex flex-wrap gap-1.5">
              <Pill tone="primary">{c.symbol}</Pill>
              <Pill>NFT collection</Pill>
              {c.non_transferable && (
                <Pill tone="warn" title="Its NFTs stay with whoever they were minted to">
                  Cannot be moved
                </Pill>
              )}
              {c.max_supply == null && c.mint_authority && <Pill>No limit on supply</Pill>}
            </p>
          </div>
        }
        text={meta?.description}
        actions={
          <>
            <StarButton kind="address" id={c.collection} label={name} />
            <ShareAddress address={c.collection} title={name} />
            {trade && !c.non_transferable && (
              <PillButton arrow className="h-9 text-[13px]" onClick={() => window.open(trade, '_blank', 'noopener')}>
                Buy or sell
              </PillButton>
            )}
          </>
        }
      >
        <Stats
          items={[
            { label: 'NFTs', value: c.supply.toLocaleString('en-US'), sub: c.max_supply ? `of ${c.max_supply.toLocaleString('en-US')} at most` : c.burned ? `${c.burned.toLocaleString('en-US')} burned` : c.mint_authority ? 'more can be minted' : 'no more can be minted' },
            { label: 'Holders', value: items ? holders.length.toLocaleString('en-US') : <Shimmer className="h-7 w-14" />, sub: items && !all ? `of the first ${read.toLocaleString('en-US')}` : 'accounts' },
            { label: 'Cheapest', value: market.data && items ? floor ? <Price listing={floor} /> : '—' : <Shimmer className="h-7 w-24" />, sub: listings.size ? `${listings.size} for sale` : 'none for sale' },
            { label: 'Sold', value: market.data ? sales.length.toLocaleString('en-US') : <Shimmer className="h-7 w-12" />, sub: c.royalty_bps ? `${(c.royalty_bps / 100).toFixed(2).replace(/\.?0+$/, '')}% of each sale to its creator` : 'no royalty' },
          ]}
        />
      </PageHeader>

      <div className={cn(WRAP, 'pb-20')}>
        <div className="frost sticky top-14 z-20 -mx-4 border-b px-3 sm:-mx-8 sm:px-7">
          <LineTabs
            tabs={[
              { id: 'items', label: 'NFTs', count: c.supply },
              { id: 'activity', label: 'What happened', count: events?.length || undefined },
              { id: 'about', label: 'Holders and rules' },
            ]}
            value={tab}
            onChange={setTab}
            label="Parts of this collection"
            className="h-12"
          />
        </div>

        {tab === 'items' && (
          <div className="rise-in mt-6">
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <label className="field flex h-9 w-full items-center gap-2 rounded-full px-3.5 sm:w-52">
                <Search className="h-3.5 w-3.5 text-muted-foreground" />
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Name or number" aria-label="Find an NFT by name or number" className="w-full bg-transparent text-[13px] outline-none placeholder:text-muted-foreground" />
              </label>
              {[...traits.entries()]
                .filter(([, v]) => v.size > 1)
                .slice(0, 6)
                .map(([type, values]) => (
                  <Menu
                    key={type}
                    label={type}
                    className="w-56"
                    trigger={
                      <button type="button" className={cn('press inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px]', want[type] ? 'border-foreground bg-foreground text-background' : 'border-foreground/15 hover:border-foreground/40')}>
                        {want[type] ?? type} <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                      </button>
                    }
                  >
                    {(close) => (
                      <>
                        {want[type] && (
                          <MenuItem
                            icon={<X />}
                            onClick={() => {
                              setWant(({ [type]: _, ...rest }) => rest)
                              close()
                            }}
                          >
                            Any {type.toLowerCase()}
                          </MenuItem>
                        )}
                        {[...values.entries()]
                          .sort((a, b) => a[1] - b[1])
                          .map(([v, n]) => (
                            <MenuItem
                              key={v}
                              hint={n}
                              active={want[type] === v}
                              onClick={() => {
                                setWant((w) => ({ ...w, [type]: v }))
                                close()
                              }}
                            >
                              {v}
                            </MenuItem>
                          ))}
                      </>
                    )}
                  </Menu>
                ))}
              {listings.size > 0 && (
                <button type="button" aria-pressed={forSale} onClick={() => setForSale((f) => !f)} className={cn('press h-9 rounded-full border px-3.5 text-[13px]', forSale ? 'border-foreground bg-foreground text-background' : 'border-foreground/15 hover:border-foreground/40')}>
                  For sale <span className="num opacity-60">{listings.size}</span>
                </button>
              )}
              <div className="ml-auto">
                <Segment<Sort>
                  options={[
                    { value: 'id' as Sort, label: 'By number' },
                    { value: 'new' as Sort, label: 'Newest' },
                    ...(listings.size ? [{ value: 'price' as Sort, label: 'Cheapest' }] : []),
                  ]}
                  value={sort}
                  onChange={setSort}
                  label="Order"
                />
              </div>
            </div>
            {!items ? (
              <div className={GALLERY}>
                {Array.from({ length: Math.min(10, c.supply || 5) }, (_, i) => (
                  <Shimmer key={i} className="aspect-[4/5] w-full rounded-xl" />
                ))}
              </div>
            ) : shown.length ? (
              <div className={GALLERY}>
                {shown.map((n) => (
                  <NftCard key={n.token_id} nft={n} collectionName={c.name} listing={listings.get(n.token_id)} />
                ))}
              </div>
            ) : (
              <Panel>
                <Nothing
                  title={filtered ? 'None like that' : c.minted ? 'All of them were burned' : 'None minted yet'}
                  action={
                    filtered ? (
                      <PillButton
                        variant="outline"
                        className="h-9 text-[13px]"
                        onClick={() => {
                          setText('')
                          setWant({})
                          setForSale(false)
                        }}
                      >
                        Show them all
                      </PillButton>
                    ) : undefined
                  }
                >
                  {filtered && !all ? `Among the first ${read.toLocaleString('en-US')} read so far.` : undefined}
                </Nothing>
              </Panel>
            )}
            {items && !all && (
              <div className="mt-6 flex justify-center">
                <PillButton variant="outline" onClick={() => void more(read)} disabled={busy} className="h-9 text-[13px]">
                  {busy ? 'Reading…' : `Show more (${(c.minted - read).toLocaleString('en-US')} left)`}
                </PillButton>
              </div>
            )}
          </div>
        )}

        {tab === 'activity' && (
          <div className="rise-in mt-6">
            <Panel>
              <NftEvents events={events} subject={(e) => <NftName collection={c} id={e.tokenId} name={metas.get(e.tokenId)?.name} />} />
            </Panel>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Mints by its creator, and listings and sales on the QRDX NFT market. The node does not file other transfers under a collection, so an NFT someone sent directly shows on their account, not here.</p>
          </div>
        )}

        {tab === 'about' && (
          <div className="rise-in mt-6 grid items-start gap-6 lg:grid-cols-2">
            <Panel title="Who holds them" right={!all && items ? `the first ${read.toLocaleString('en-US')} read` : undefined}>
              {!items ? (
                <Shimmer className="m-5 h-24" />
              ) : (
                holders.slice(0, 12).map((h) => (
                  <div key={h.owner} className="border-b border-foreground/[0.07] px-4 py-3 text-[13px] last:border-b-0 sm:px-5">
                    <div className="flex items-center justify-between gap-3">
                      <AddressLink address={h.owner} avatar />
                      <span className="num text-muted-foreground">
                        {h.n} · {((h.n / items.length) * 100).toFixed(0)}%
                      </span>
                    </div>
                    <Meter value={h.n / items.length} className="mt-2.5" />
                  </div>
                ))
              )}
            </Panel>
            <Panel title="Rules">
              <Row k="Made by">
                <AddressLink address={c.creator} />
              </Row>
              <Row k="In block">
                <BlockLink height={c.created_height} />
              </Row>
              <Row k="Can mint more" hint="The one account that may add NFTs to this collection.">
                {c.mint_authority ? <AddressLink address={c.mint_authority} /> : 'No one'}
              </Row>
              <Row k="Can change what they show" hint="Whoever may point an NFT at another picture or text.">
                {c.update_authority ? <AddressLink address={c.update_authority} /> : 'No one'}
              </Row>
              {c.royalty_bps > 0 && (
                <Row k="Royalty goes to">
                  <AddressLink address={c.royalty_recipient} />
                </Row>
              )}
              {site && (
                <Row k="Website">
                  <a href={site} target="_blank" rel="noreferrer noopener nofollow" className={INK}>
                    {site.replace(/^https?:\/\//, '')}
                  </a>
                </Row>
              )}
              {c.uri && !c.uri.startsWith('data:') && (
                <Row k="Metadata" wrap>
                  <a href={resolveUri(c.uri) ?? '#'} target="_blank" rel="noreferrer noopener nofollow" className={INK}>
                    {c.uri}
                  </a>
                </Row>
              )}
              {c.uri.startsWith('data:') && <Row k="Metadata">Kept on the chain itself</Row>}
              <Row k="For contracts">An ERC-721 at this same address</Row>
            </Panel>
          </div>
        )}
      </div>
    </>
  )
}

function NftName({ collection, id, name }: { collection: NftCollection; id: string; name?: string }) {
  return (
    <Link href={`/address/${collection.collection}?nft=${id}`} className={cn(INK, 'font-medium')}>
      {name ?? `${collection.name} #${id}`}
    </Link>
  )
}
