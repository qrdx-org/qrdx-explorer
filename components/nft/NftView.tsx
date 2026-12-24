'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { AddressLink, BlockLink, CopyButton, INK, StarButton } from '@/components/explorer/common'
import { useAsync } from '@/components/explorer/hooks'
import { CopyLink } from '@/components/explorer/Share'
import { useTitle } from '@/components/explorer/useTitle'
import { Meter, Panel, Pill, Row } from '@/components/explorer/ui'
import { Block, iconButton, Nothing, PageHeader, PillButton, Shimmer, Tip, WRAP } from '@/components/motion'
import { sameAccount } from '@/lib/qrdx/account-id'
import { tradeLink } from '@/lib/qrdx/indexed'
import { getNftOps, type Listing, type NftEvent } from '@/lib/qrdx/nft-activity'
import { getNft, resolveUri, type Nft, type NftCollection, type NftMetadata } from '@/lib/qrdx/nfts'
import { cn } from '@/lib/utils'
import { GALLERY } from './AccountNfts'
import { NftEvents } from './NftEvents'
import { NftCard, NftImage, Price, traitsOf, useNftMetadata } from './NftMedia'

/** One NFT: its picture, what it is made of and how rare that is, who has it and how it got there. */
export function NftView({ collection: c, tokenId, items, metas, traits, events, listing }: { collection: NftCollection; tokenId: string; items: Nft[] | null; metas: Map<string, NftMetadata | null>; traits: Map<string, Map<string, number>>; events: NftEvent[] | null; listing?: Listing }) {
  const router = useRouter()
  const [got, setGot] = useState<{ id: string; nft: Nft | null } | null>(null)
  useEffect(() => {
    let live = true
    getNft(c.collection, tokenId).then((nft) => live && setGot({ id: tokenId, nft }))
    return () => {
      live = false
    }
  }, [c.collection, tokenId])
  // The gallery has most of them already: moving to the next shows it at once.
  const n = items?.find((i) => i.token_id === tokenId) ?? (got?.id === tokenId ? got.nft : undefined)
  const meta = useNftMetadata(n?.uri || undefined)
  const name = n?.name || meta?.name || `${c.name} #${tokenId}`
  useTitle(name)

  const at = items?.findIndex((i) => i.token_id === tokenId) ?? -1
  const before = at > 0 ? items![at - 1].token_id : null
  const after = at >= 0 && at < (items?.length ?? 0) - 1 ? items![at + 1].token_id : null
  const open = (id: string | null) => id && router.replace(`/address/${c.collection}?nft=${id}`, { scroll: false })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role=dialog]')) return
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
      if (e.key === 'ArrowLeft') open(before)
      if (e.key === 'ArrowRight') open(after)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Transfers are filed under the accounts in them: ask the owner's history too.
  const owner = n?.owner
  const sent = useAsync(() => (owner && !sameAccount(owner, c.mint_authority ?? c.creator) ? getNftOps(owner, c.collection, 1).catch(() => []) : Promise.resolve([])), [owner, c.collection])
  const story = useMemo(() => {
    if (!events) return null
    const mine = [...events, ...(sent.data ?? [])].filter((e) => e.tokenId === tokenId)
    return [...new Map(mine.map((e) => [`${e.tx}:${e.kind}`, e])).values()].sort((a, b) => b.height - a.height)
  }, [events, sent.data, tokenId])

  // The five that follow it, going round to the first.
  const near = items ? [...items.slice(at + 1), ...items.slice(0, Math.max(0, at))].slice(0, 5) : []
  const mine = traitsOf(meta)
  const counted = metas.size
  const trade = c.non_transferable ? null : tradeLink(`/nfts/${c.collection}?item=${tokenId}`)
  const media = resolveUri(meta?.animation_url)

  if (n === null)
    return (
      <PageHeader back={{ href: `/address/${c.collection}`, label: c.name }} title={[{ text: `There is no #${tokenId}` }]} text="It was never minted, or it was burned." />
    )

  return (
    <>
      <PageHeader
        back={{ href: `/address/${c.collection}`, label: c.name }}
        title={[{ text: name }]}
        under={
          <p className="flex flex-wrap gap-1.5">
            {!name.includes(`#${tokenId}`) && <Pill>#{tokenId}</Pill>}
            <Pill>{c.symbol}</Pill>
            {listing && (
              <Pill tone="bid">
                For sale at <Price listing={listing} />
              </Pill>
            )}
            {c.non_transferable && <Pill tone="warn">Cannot be moved</Pill>}
          </p>
        }
        text={meta?.description}
        actions={
          <>
            <StarButton kind="address" id={`${c.collection}?nft=${tokenId}`} label={name} />
            <CopyLink />
            {trade && (
              <PillButton arrow className="h-9 text-[13px]" onClick={() => window.open(trade, '_blank', 'noopener')}>
                {listing ? 'Buy it' : 'Make it yours'}
              </PillButton>
            )}
            <span className="flex gap-1">
              <Tip text="The one before" keys="←">
                <button type="button" aria-label="The one before" disabled={!before} onClick={() => open(before)} className={cn(iconButton(), 'h-9 w-9 rounded-full border border-foreground/15 disabled:opacity-30')}>
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </Tip>
              <Tip text="The next one" keys="→">
                <button type="button" aria-label="The next one" disabled={!after} onClick={() => open(after)} className={cn(iconButton(), 'h-9 w-9 rounded-full border border-foreground/15 disabled:opacity-30')}>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </Tip>
            </span>
          </>
        }
      />
      <div className={cn(WRAP, 'pb-20 pt-8')}>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] lg:gap-8">
          <div className="lg:sticky lg:top-20">
            <div key={tokenId} className="rise-in overflow-hidden rounded-2xl border bg-card">{n ? <NftImage uri={n.uri} name={name} /> : <Shimmer className="aspect-square w-full" />}</div>
            {media && (
              <a href={media} target="_blank" rel="noreferrer noopener nofollow" className={cn(INK, 'mt-3 inline-block text-[13px]')}>
                Open its media
              </a>
            )}
          </div>
          <div className="space-y-6">
            <Panel title="Who has it">
              <Row k="Owner">{n ? <AddressLink address={n.owner} avatar copy /> : '…'}</Row>
              <Row k="Minted in">{n ? <BlockLink height={n.minted_height} /> : '…'}</Row>
              {n?.approved && (
                <Row k="May also move it" hint="An account its owner allowed to move this one NFT, such as a market.">
                  <AddressLink address={n.approved} />
                </Row>
              )}
              <Row k="Royalty">{c.royalty_bps ? `${(c.royalty_bps / 100).toFixed(2).replace(/\.?0+$/, '')}% of each sale` : 'None'}</Row>
              <Row k="Number">
                <span className="inline-flex items-center gap-1">
                  {tokenId} <CopyButton value={tokenId} />
                </span>
              </Row>
              {n?.uri && (
                <Row k="Metadata" wrap>
                  {n.uri.startsWith('data:') ? (
                    'Kept on the chain itself'
                  ) : (
                    <a href={resolveUri(n.uri) ?? '#'} target="_blank" rel="noreferrer noopener nofollow" className={INK}>
                      {n.uri}
                    </a>
                  )}
                </Row>
              )}
            </Panel>
            {mine.length > 0 && (
              <Panel title="What it is made of" right={counted > 1 ? `of ${counted.toLocaleString('en-US')} read` : undefined}>
                {mine.map((t, i) => {
                  const same = traits.get(t.type)?.get(t.value) ?? 0
                  const share = counted ? same / counted : 0
                  return (
                    <div key={i} className="border-b border-foreground/[0.07] px-4 py-3 text-[13px] last:border-b-0 sm:px-5">
                      <div className="flex justify-between gap-4">
                        <span className="text-muted-foreground">{t.type}</span>
                        <span className="min-w-0 truncate font-medium">{t.value}</span>
                      </div>
                      {counted > 1 && same > 0 && (
                        <div className="mt-2 flex items-center gap-3">
                          <Meter value={share} className="flex-1" />
                          <span className="num w-28 text-right text-xs text-muted-foreground">{same === 1 ? 'the only one' : `${same} have it, ${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`}</span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </Panel>
            )}
            <Panel title="How it got here">{story && !story.length ? <Nothing title="Nothing on record">It was minted in the block above.</Nothing> : <NftEvents events={story} />}</Panel>
          </div>
        </div>
        {(items?.length ?? 0) > 1 && (
          <Block label={`More of ${c.name}`} right={<Link href={`/address/${c.collection}`} className={INK}>All {c.supply.toLocaleString('en-US')}</Link>}>
            <div className={GALLERY}>
              {near.map((i) => (
                <NftCard key={i.token_id} nft={i} collectionName={c.name} />
              ))}
            </div>
          </Block>
        )}
      </div>
    </>
  )
}
