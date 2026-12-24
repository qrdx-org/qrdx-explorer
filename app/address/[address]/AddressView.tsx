'use client'

import { Suspense, useEffect, useState } from 'react'
import { AccountView } from '@/components/address/AccountView'
import { TokenView } from '@/components/address/TokenView'
import { ErrorState, LoadingState } from '@/components/explorer/common'
import { WRAP } from '@/components/motion'
import { CollectionView } from '@/components/nft/CollectionView'
import { cn } from '@/lib/utils'
import { detectAddressFormat } from '@/lib/qrdx'
import { getToken, type NativeToken } from '@/lib/qrdx/indexed'
import { getNftCollection, type NftCollection } from '@/lib/qrdx/nfts'

/**
 * An address: a native token gets the token view (price, markets, pools, trades); a native NFT
 * collection the collection view (its NFTs, ?nft=ID for one); anything else the account view
 * (holdings, NFTs, activity, history, trading, validator, and a contract's code and events).
 */
export function AddressView({ address }: { address: string }) {
  const format = detectAddressFormat(address)
  const evm = /^0x[0-9a-fA-F]{40}$/.test(address)
  const [token, setToken] = useState<NativeToken | null | undefined>(evm ? undefined : null)
  const [collection, setCollection] = useState<NftCollection | null | undefined>(evm ? undefined : null)

  useEffect(() => {
    if (!evm) return
    let live = true
    getToken(address).then((t) => live && setToken(t))
    getNftCollection(address).then((c) => live && setCollection(c))
    return () => {
      live = false
    }
  }, [address, evm])

  if (!format)
    return (
      <div className={cn(WRAP, 'py-10')}>
        <ErrorState title="Not a QRDX address" error={`“${address}” is none of the kinds QRDX uses: 0xPQ… (post-quantum), 0xPQMS… (multisig), 0x… (EVM, a contract or a token), the protocol’s own such as 0xSUBA…, 0xUVLT… or 0xPOOL…, and the legacy Q… and R….`} />
      </div>
    )
  if (token) return <TokenView token={token} />
  if (collection)
    return (
      <Suspense>
        <CollectionView collection={collection} />
      </Suspense>
    )
  if (token === undefined || collection === undefined)
    return (
      <div className={cn(WRAP, 'py-10')}>
        <LoadingState label="Reading the address" />
      </div>
    )
  return <AccountView address={address} />
}
