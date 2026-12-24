'use client'

import Link from 'next/link'
import { assetSymbol, isNativeAsset, type IndexedTx } from '@/lib/qrdx/indexed'
import { fmtNum } from '@/lib/num'
import { tell } from '@/lib/story'
import { cn } from '@/lib/utils'
import { AddressLink, INK } from './common'
import { useTokenMap } from './data'

/** An asset by its symbol, opening its page. */
export function Asset({ id, className }: { id: string | null | undefined; className?: string }) {
  const tokens = useTokenMap()
  if (!id) return null
  if (isNativeAsset(id)) return <span className={className}>QRDX</span>
  // Collateral and perps are named, not addressed.
  if (!id.startsWith('0x')) return <span className={className}>{id}</span>
  return (
    <Link href={`/address/${id}`} data-peek={`address:${id}`} className={cn(INK, className)}>
      {assetSymbol(id, tokens)}
    </Link>
  )
}

/** What a transaction did, as a sentence whose amounts, tokens and accounts open. `who` starts it with the sender. */
export function Story({ tx, who = false, className }: { tx: IndexedTx; who?: boolean; className?: string }) {
  return (
    <span className={className}>
      {who && tx.sender && (
        <>
          <AddressLink address={tx.sender} className="align-baseline" />{' '}
        </>
      )}
      {tell(tx).map((p, i) => (
        <span key={i}>
          {i > 0 && ' '}
          {typeof p === 'string' ? (
            p
          ) : 'amount' in p ? (
            <span className="num whitespace-nowrap font-medium text-foreground">
              {fmtNum(p.amount)} <Asset id={p.asset} />
            </span>
          ) : 'pair' in p ? (
            <span className="whitespace-nowrap font-medium text-foreground">
              {p.pair.split(':').map((a, j) => (
                <span key={j}>
                  {j > 0 && '/'}
                  <Asset id={a} />
                </span>
              ))}
            </span>
          ) : 'token' in p ? (
            <Asset id={p.token} className="font-medium text-foreground" />
          ) : p.address ? (
            <AddressLink address={p.address} className="align-baseline" />
          ) : null}
        </span>
      ))}
    </span>
  )
}
