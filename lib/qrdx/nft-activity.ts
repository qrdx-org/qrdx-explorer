import { getActiveNetwork, rpcCall } from './client'
import { decodeLog, topicOf, type RawLog } from './contracts'
import { accountId, sameAccount } from './account-id'
import { getAddressHistory, type IndexedTx } from './indexed'
import { formatUnits } from './encoding'
import type { Nft } from './nfts'

/**
 * What happened to a collection's NFTs. The node files a transaction under the accounts in it, not under
 * the collection, so this is put together from the two places that do name it: the market contract's
 * events (listings, sales) and the history of the account that mints.
 */
export interface NftEvent {
  kind: 'mint' | 'list' | 'unlist' | 'sale' | 'send' | 'burn'
  collection: string
  tokenId: string
  /** Who did it: the seller of a listing, the buyer of a sale. */
  who: string
  /** The other side: who a minted or sent NFT went to, who sold it. */
  other: string | null
  /** In whole units of `currency` ("QRDX" or a token's address). */
  price: string | null
  currency: string | null
  tx: string
  height: number
  /** Unix seconds; null for contract events, which carry a height only. */
  time: number | null
}

export interface Listing {
  tokenId: string
  seller: string
  price: string
  currency: string
}

const LISTED = topicOf('Listed(address,uint256,address,address,uint256)')
const DELISTED = topicOf('Delisted(address,uint256,address)')
const SOLD = topicOf('Sold(address,uint256,address,address,address,uint256,address,uint256)')

/** The market's events for one collection, or for all of them. Newest first. */
export async function getMarketEvents(collection?: string): Promise<NftEvent[]> {
  const address = getActiveNetwork().nftMarket
  if (!address) return []
  const topics = [[LISTED, DELISTED, SOLD], ...(collection ? [`0x${collection.slice(2).toLowerCase().padStart(64, '0')}`] : [])]
  const logs = await rpcCall<RawLog[]>('eth_getLogs', [{ address, topics, fromBlock: '0x0', toBlock: 'latest' }])
  return logs
    .map(decodeLog)
    .flatMap((l): NftEvent[] => {
      const a = Object.fromEntries(l.args.map((x) => [x.name, x.value]))
      if (!l.name || !a.collection) return []
      const kind = l.name === 'Sold' ? 'sale' : l.name === 'Listed' ? 'list' : 'unlist'
      return [
        {
          kind,
          collection: a.collection,
          tokenId: a.tokenId,
          who: kind === 'sale' ? a.buyer : a.seller,
          other: kind === 'sale' ? a.seller : null,
          price: a.price ? formatUnits(BigInt(a.price), 18) : null,
          currency: a.currency ? (/^0x0{40}$/.test(a.currency) ? 'QRDX' : a.currency) : null,
          tx: l.tx,
          height: l.block,
          time: null,
        },
      ]
    })
    .sort((a, b) => b.height - a.height)
}

const OPS: Record<string, NftEvent['kind']> = { NFT_MINT: 'mint', NFT_TRANSFER: 'send', NFT_BURN: 'burn' }

/** The native NFT transactions of an account in one collection: mints, transfers, burns. */
export async function getNftOps(account: string, collection: string, pages = 4): Promise<NftEvent[]> {
  const out: IndexedTx[] = []
  let cursor: string | null = null
  for (let i = 0; i < pages; i++) {
    const page = await getAddressHistory(account, { limit: 500, cursor, kinds: 'exchange' })
    out.push(...page.transactions)
    cursor = page.next_cursor
    if (!cursor) break
  }
  const c = collection.toLowerCase()
  return out.flatMap((t): NftEvent[] => {
    const p = (t.detail?.params ?? {}) as Record<string, unknown>
    const kind = OPS[t.op ?? '']
    const id = p.token_id ?? (t.detail as Record<string, unknown> | null)?.token_id
    if (!kind || t.status === 'failed' || String(p.collection ?? '').toLowerCase() !== c || id == null) return []
    return [{ kind, collection: c, tokenId: String(id), who: t.sender ?? '', other: typeof p.to === 'string' ? p.to : (t.target ?? null), price: null, currency: null, tx: t.tx_hash, height: t.block_height, time: t.timestamp }]
  })
}

/** What is for sale now: each NFT's last market event is a listing, and its lister still owns it. */
export function listingsOf(events: NftEvent[], owners: Pick<Nft, 'token_id' | 'owner'>[]): Map<string, Listing> {
  const last = new Map<string, NftEvent>()
  for (const e of [...events].sort((a, b) => a.height - b.height)) if (e.kind === 'list' || e.kind === 'unlist' || e.kind === 'sale') last.set(e.tokenId, e)
  const out = new Map<string, Listing>()
  for (const n of owners) {
    const e = last.get(n.token_id)
    if (e?.kind === 'list' && e.price && e.currency && sameAccount(e.who, n.owner)) out.set(n.token_id, { tokenId: n.token_id, seller: accountId(e.who), price: e.price, currency: e.currency })
  }
  return out
}
