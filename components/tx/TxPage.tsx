'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { useHead } from '@/components/explorer/ChainProvider'
import { AddressLink, BlockLink, CopyButton, ErrorState, LoadingState, StarButton, TimeAgo } from '@/components/explorer/common'
import { useTokenMap, useUsdPrices, usdOf } from '@/components/explorer/data'
import { useAsync, useHeaders } from '@/components/explorer/hooks'
import { SettlingTrack } from '@/components/explorer/Settling'
import { CopyLink } from '@/components/explorer/Share'
import { Asset, Story } from '@/components/explorer/Story'
import { TxRows } from '@/components/explorer/TxRows'
import { Panel, Pill, Row, fmtNum, fmtUsd } from '@/components/explorer/ui'
import { useTitle } from '@/components/explorer/useTitle'
import { Disclosure, PageHeader, PillButton, Shimmer, Stats, TxMark, WRAP } from '@/components/motion'
import { fillsOf, flowOf, whyFailed } from '@/lib/flow'
import { formatAddress } from '@/lib/format'
import { remember } from '@/lib/kept'
import { opLabel } from '@/lib/ops'
import { getBlockHeaderRange, getTransaction, nodeRequest, rpcCallOptional, strip0x, type ExplorerTransaction, type TransactionLookup } from '@/lib/qrdx'
import { sameAccount } from '@/lib/qrdx/account-id'
import { isAccountAddress } from '@/lib/qrdx/accounts'
import { getAddressHistory, getBlockTransactions, getIndexedTransaction, isOracleVote, tradeLink, type IndexedTxDetail } from '@/lib/qrdx/indexed'
import { tellText } from '@/lib/story'
import { cn } from '@/lib/utils'
import { BatchSteps, ContractDetails, Hex, NativeDetails, ParamRows, unitsOf } from './Details'
import { FlowDiagram } from './Flow'

type P = Record<string, unknown>
interface Receipt {
  success: boolean
  error: string
  gas_used: number
  gas_price?: number
  fee?: string
  data?: P
}

/** A transaction found only by the older ways (not in the node's index), in the index's shape. */
const asIndexed = (t: ExplorerTransaction): IndexedTxDetail =>
  ({
    tx_hash: t.hash,
    block_height: t.blockHeight ?? 0,
    position: t.index,
    timestamp: t.timestamp ?? 0,
    kind: t.kind === 'native' ? 'transfer' : t.kind === 'contract' ? 'evm' : t.kind,
    op: t.kind === 'contract' ? 'CALL' : t.kind === 'evm' && t.evm?.input === '0x' ? 'TRANSFER' : null,
    sender: t.from,
    target: t.to,
    asset: 'QRDX',
    amount: t.value,
    status: t.status === 'failed' ? 'failed' : 'success',
    fee: t.fee,
    error: null,
    detail: {},
  }) as unknown as IndexedTxDetail

/** One transaction, of any kind: what it did, what moved, how settled it is, and everything it carried. */
export function TxPage({ hash }: { hash: string }) {
  const [indexed, setIndexed] = useState<IndexedTxDetail | null | undefined>(undefined)
  const [lookup, setLookup] = useState<TransactionLookup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let live = true
    setError(null)
    void (async () => {
      const found = await getIndexedTransaction(hash)
      if (!live) return
      if (found) return setIndexed(found)
      try {
        const r = await getTransaction(hash)
        if (!live) return
        setLookup(r)
        setIndexed(r.transaction ? asIndexed(r.transaction) : null)
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : 'The lookup failed')
      }
    })()
    return () => {
      live = false
    }
  }, [hash, nonce])

  // Not on the chain yet: blocks come four a second, so the index is asked rather than each block read.
  useEffect(() => {
    if (indexed !== null) return
    const t = setInterval(() => void getIndexedTransaction(hash).then((found) => found && setIndexed(found)), 1500)
    return () => clearInterval(t)
  }, [indexed, hash])

  if (error)
    return (
      <div className={cn(WRAP, 'py-10')}>
        <ErrorState title="This transaction could not be read" error={error} onRetry={() => setNonce((n) => n + 1)} />
      </div>
    )
  if (indexed === undefined)
    return (
      <div className={cn(WRAP, 'py-10')}>
        <LoadingState label="Finding the transaction" />
      </div>
    )
  if (indexed === null) return <Waiting hash={hash} lookup={lookup} />
  return <Found tx={indexed} raw={lookup?.transaction ?? null} />
}

function Waiting({ hash, lookup }: { hash: string; lookup: TransactionLookup | null }) {
  const head = useHead()
  useTitle('Waiting for a transaction')
  return (
    <PageHeader
      back={{ href: '/transactions', label: 'Transactions' }}
      badge={<TxMark status="pending" size={30} />}
      title={[{ text: 'Not on the chain' }, { text: 'yet', serif: true }]}
      under={<Hash value={hash} />}
      text={
        <>
          If it was only just sent, it appears here by itself: this page checks each new block{head >= 0 && <span className="num"> (now #{head.toLocaleString('en-US')})</span>}. If it was sent a while ago, look at the hash again, and at which network you are on.
          {lookup?.scanLimited && <span className="mt-2 block text-xs">This node limits how far back it lets a visitor look, so a very old contract call may exist and still not be found.</span>}
        </>
      }
    />
  )
}

const Hash = ({ value }: { value: string }) => (
  <span className="flex items-start gap-1.5 text-muted-foreground">
    <span className="break-all font-mono text-xs leading-relaxed">{value}</span>
    <CopyButton value={value} label="Copy the hash" />
  </span>
)

function Found({ tx, raw }: { tx: IndexedTxDetail; raw: ExplorerTransaction | null }) {
  const tokens = useTokenMap()
  const isExchange = tx.kind === 'exchange'
  const isEvm = tx.kind === 'evm'
  const failed = tx.status === 'failed'
  const height = tx.block_height
  const header = useHeaders([height], 2).get(height) ?? null
  const usd = usdOf(useUsdPrices(['QRDX']), 'QRDX')

  // What came of it: the exchange's receipt, or a contract call's.
  const receipt = useAsync<Receipt | null>(() => (isExchange ? nodeRequest<Receipt | null>('get_exchange_receipt', { query: { tx_hash: strip0x(tx.tx_hash) } }).catch(() => null) : Promise.resolve(null)), [tx.tx_hash])
  // The transaction as it was signed. Its block is known, so only that block is read.
  const signed = useAsync<{ tx: ExplorerTransaction | null; receipt: Record<string, any> | null } | null>(async () => {
    if (isExchange) return null
    if (raw) return { tx: raw, receipt: null }
    if (isEvm) {
      const [blocks, r] = await Promise.all([getBlockHeaderRange(height, 1).catch(() => []), rpcCallOptional<Record<string, any>>('eth_getTransactionReceipt', [`0x${strip0x(tx.tx_hash)}`]).catch(() => null)])
      const key = strip0x(tx.tx_hash).toLowerCase()
      return { tx: blocks[0]?.transactions.find((t) => strip0x(t.hash).toLowerCase() === key) ?? null, receipt: r }
    }
    return { tx: (await getTransaction(tx.tx_hash).catch(() => null))?.transaction ?? null, receipt: null }
  }, [tx.tx_hash])

  const near = useAsync(async () => {
    const [block, before] = await Promise.all([
      getBlockTransactions(height).then((b) => b.transactions.filter((t) => !isOracleVote(t) && t.tx_hash !== tx.tx_hash)).catch(() => []),
      // The cursor is exclusive: rows older than this one.
      tx.sender ? getAddressHistory(tx.sender, { limit: 4, cursor: `${height}:${tx.position}` }).then((p) => p.transactions.filter((t) => t.tx_hash !== tx.tx_hash).slice(0, 4)).catch(() => []) : Promise.resolve([]),
    ])
    return { block, before }
  }, [tx.tx_hash])

  const short = tellText(tx, tokens, (a) => formatAddress(a, 6, 4))
  useTitle(opLabel(tx))
  useEffect(() => remember({ kind: 'tx', id: tx.tx_hash, label: short.charAt(0).toUpperCase() + short.slice(1) }), [tx.tx_hash, short])

  const data = receipt.data?.data
  const params = ((tx.detail as P)?.params ?? {}) as P
  const flow = useMemo(() => flowOf(tx, data), [tx, data])
  const fills = fillsOf(data)
  const actions = tx.op === 'BATCH' && Array.isArray(params.actions) ? (params.actions as { op?: string; params?: P }[]) : null
  // The index lists accounts by their short key: show each by the address it was named with here.
  const people = useMemo(() => {
    const named = [tx.sender, tx.target, ...Object.values(params), ...fills.flatMap((f) => [f.maker, f.taker])].filter((a): a is string => isAccountAddress(a))
    return (tx.accounts ?? []).map((a) => ({ ...a, address: named.find((x) => sameAccount(x, a.address)) ?? a.address }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tx, data])
  const units = unitsOf(tx.op, params)
  const why = whyFailed(tx.error)
  const fee = tx.fee ?? receipt.data?.fee ?? null
  const gasUsed = receipt.data?.gas_used ?? (tx.detail as P | null)?.gas_used
  const gasPrice = receipt.data?.gas_price ?? Number((tx.detail as P | null)?.gas_price ?? 0)
  const market = typeof params.pair === 'string' ? params.pair.split(':') : typeof params.token_in === 'string' && typeof params.token_out === 'string' ? [params.token_in, params.token_out] : null
  const trade = market && tokens.size ? tradeLink(`/trade/${market.map((a) => (a.toUpperCase() === 'QRDX' ? 'qrdx' : a)).join('/')}`) : null

  return (
    <div>
      <PageHeader
        back={{ href: '/transactions', label: 'Transactions' }}
        badge={<TxMark status={failed ? 'failed' : 'success'} size={30} />}
        title={failed ? [{ text: opLabel(tx) }, { text: 'failed', serif: true }] : [{ text: opLabel(tx) }]}
        under={<Hash value={tx.tx_hash} />}
        text={<Story tx={tx} who className="text-[16px] sm:text-[17px]" />}
        actions={
          <>
            <StarButton kind="tx" id={tx.tx_hash} label={short.charAt(0).toUpperCase() + short.slice(1)} />
            <CopyLink />
            {trade && (
              <PillButton href={trade} variant="outline" className="h-9 text-[13px]" icon={<ArrowUpRight />}>
                Open the market
              </PillButton>
            )}
          </>
        }
      >
        <Stats
          items={[
            { label: 'Block', value: <BlockLink height={height} />, sub: `position ${tx.position + 1} in it` },
            { label: 'When', value: tx.timestamp ? <TimeAgo timestamp={tx.timestamp} /> : '…', sub: tx.timestamp ? new Date(tx.timestamp * 1000).toLocaleString() : undefined },
            { label: 'Fee', value: fee && Number(fee) > 0 ? <span className="whitespace-nowrap">{fmtNum(fee, 8)} <span className="text-sm font-normal text-muted-foreground">QRDX</span></span> : 'None', sub: fee && usd && Number(fee) > 0 ? (Number(fee) * Number(usd.price) < 0.01 ? 'less than a cent' : `about ${fmtUsd(Number(fee) * Number(usd.price))}`) : undefined },
            { label: 'Work done', value: gasUsed ? Number(gasUsed).toLocaleString('en-US') : '–', sub: gasUsed ? `gas${gasPrice ? `, at ${fmtNum(gasPrice / 1e9, 4)} gwei each` : ''}` : 'no gas used' },
          ]}
        />
      </PageHeader>

      <div className={cn(WRAP, 'space-y-6 py-8')}>
        {failed && (
          <div className="rounded-xl border border-ask/35 bg-ask/[0.06] px-4 py-3.5 text-[13.5px] leading-relaxed sm:px-5">
            <p>{why ?? tx.error ?? 'The chain refused it. Its fee was still paid.'}</p>
            {why && <p className="num mt-1 text-xs text-muted-foreground">{tx.error}</p>}
          </div>
        )}
        {flow && (
          <Panel title="What moved">
            <FlowDiagram flow={flow} failed={failed} />
          </Panel>
        )}

        <Panel title="How settled it is" bodyClassName="px-4 py-5 sm:px-6 sm:py-6">
          <SettlingTrack block={header} first={{ title: <>In block <BlockLink height={height} /></>, text: tx.timestamp ? new Date(tx.timestamp * 1000).toLocaleTimeString() : undefined }} />
        </Panel>

        {actions ? (
          <Panel title={`${actions.length} actions, signed as one`}>
            <BatchSteps actions={actions} results={Array.isArray(data?.results) ? (data.results as P[]) : []} />
          </Panel>
        ) : (
          isExchange && (
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Panel title="What was asked">
                <ParamRows params={params} units={units} />
                {typeof (tx.detail as P)?.nonce === 'number' && (
                  <Row k="Nonce" hint="How many operations the account had signed before this one. It stops the same one being used twice.">
                    {String((tx.detail as P).nonce)}
                  </Row>
                )}
              </Panel>
              <Panel title="What came of it">
                {receipt.loading ? (
                  <div className="space-y-3 p-5">
                    <Shimmer className="h-4 w-full" />
                    <Shimmer className="h-4 w-2/3" />
                  </div>
                ) : !receipt.data ? (
                  <p className="px-5 py-8 text-center text-[13px] text-muted-foreground">This node no longer keeps its receipt: it holds the latest 50,000.</p>
                ) : failed ? (
                  <p className="px-5 py-8 text-center text-[13px] text-muted-foreground">Nothing changed but the fee.</p>
                ) : !Object.keys(data ?? {}).length ? (
                  <p className="px-5 py-8 text-center text-[13px] text-muted-foreground">Done, with nothing more to report.</p>
                ) : (
                  <>
                    <ParamRows params={data ?? {}} skip={['fills', 'amount_in']} units={units} />
                    {typeof params.min_amount_out === 'string' && typeof data?.amount_out === 'string' && Number(params.min_amount_out) > 0 && (
                      <Row k="To spare" hint="How much more it received than the least it would have taken.">
                        {((Number(data.amount_out) / Number(params.min_amount_out) - 1) * 100).toFixed(2)}%
                      </Row>
                    )}
                  </>
                )}
              </Panel>
            </div>
          )
        )}

        {fills.length > 0 && (
          <Panel title={`Filled in ${fills.length} part${fills.length === 1 ? '' : 's'}`}>
            <div className="overflow-x-auto">
              <table className="num w-full text-[13px]">
                <tbody>
                  {fills.map((f, i) => {
                    const [base, quote] = f.market.split(':')
                    const flip = f.side === 'sell'
                    return (
                      <tr key={i} className="border-b border-foreground/[0.07] last:border-b-0">
                        <td className="whitespace-nowrap py-3 pl-4 pr-3 sm:pl-5">
                          <span className={flip ? 'text-ask' : 'text-bid'}>{flip ? 'Sold' : 'Bought'}</span> <span className="font-medium">{fmtNum(f.amount, 6)}</span> <Asset id={base} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">
                          for <span className="text-foreground">{fmtNum(f.quote_amount, 6)}</span> <Asset id={quote} />
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-3 text-muted-foreground md:table-cell">
                          at <span className="text-foreground">{fmtNum(f.price, 8)}</span>
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right sm:pr-5">
                          <span className="inline-flex items-center gap-2">
                            <Pill>{f.venue === 'amm' ? 'pool' : 'order book'}</Pill>
                            <AddressLink address={f.maker} />
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        )}

        {!isExchange && signed.loading && <Shimmer className="h-40 rounded-xl" />}
        {signed.data?.tx?.native && <NativeDetails tx={signed.data.tx} />}
        {isEvm && signed.data && <ContractDetails tx={signed.data.tx} receipt={signed.data.receipt} />}

        <div className="grid items-start gap-6 lg:grid-cols-2">
          {people.length > 0 && (
            <Panel title={people.length === 1 ? 'The account in it' : `The ${people.length} accounts in it`}>
              {people.map((a) => (
                <div key={a.address} data-row={`/address/${a.address}`} className="flex items-center gap-3 border-b border-foreground/[0.07] px-4 py-3 text-[13px] transition-colors last:border-b-0 sm:px-5">
                  <AddressLink address={a.address} avatar className="min-w-0" />
                  <span className="ml-auto flex shrink-0 gap-1">
                    {a.roles.map((r) => (
                      <Pill key={r}>{r.replace(/_/g, ' ')}</Pill>
                    ))}
                  </span>
                </div>
              ))}
            </Panel>
          )}
          {!!near.data?.before.length && (
            <Panel title="What the account did just before">
              <TxRows txs={near.data.before} who={false} />
            </Panel>
          )}
          {!!near.data?.block.length && (
            <Panel title="In the same block">
              <TxRows txs={near.data.block.slice(0, 5)} />
            </Panel>
          )}
        </div>

        <Disclosure card title="Everything the node says about it" summary="JSON">
          <Hex value={JSON.stringify({ transaction: tx, ...(receipt.data ? { receipt: receipt.data } : {}) }, null, 2)} />
        </Disclosure>
      </div>
    </div>
  )
}
