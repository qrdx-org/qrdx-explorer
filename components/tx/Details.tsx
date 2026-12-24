'use client'

import type { ReactNode } from 'react'
import { AddressLink, CopyButton, TxLink } from '@/components/explorer/common'
import { useTokenMap } from '@/components/explorer/data'
import { Asset } from '@/components/explorer/Story'
import { Panel, Pill, Row, fmtNum } from '@/components/explorer/ui'
import { opName } from '@/lib/ops'
import { formatUnits, NATIVE_DECIMALS, type ExplorerTransaction } from '@/lib/qrdx'
import { isAccountAddress } from '@/lib/qrdx/accounts'
import { readCall, readEvent, type DecodedArg } from '@/lib/qrdx/calldata'
import { isNativeAsset } from '@/lib/qrdx/indexed'

type P = Record<string, unknown>

/** The node's parameter names in plain words, with what the less obvious ones do. */
const WORDS: Record<string, [string, string?]> = {
  token_in: ['Gives'],
  amount_in: ['Amount given'],
  token_out: ['Wants'],
  amount_out: ['Amount received'],
  min_amount_out: ['At least', 'If the price moves so far that it would receive less than this, it fails instead.'],
  venue: ['Where', 'Which markets it may use. “auto” takes the best price from pools and the order book.'],
  path: ['Route'],
  deadline: ['Good until'],
  pair: ['Market'],
  market_id: ['Market'],
  side: ['Side'],
  order_type: ['Kind of order'],
  price: ['Price'],
  trigger_price: ['Triggers at', 'The order waits, and only goes in once the market reaches this price.'],
  tp_price: ['Takes profit at'],
  tp_limit: ['Take profit limit'],
  sl_price: ['Stops at'],
  amount: ['Amount'],
  size: ['Size'],
  leverage: ['Leverage'],
  reduce_only: ['Only closes', 'It can make a position smaller, never larger or the other way round.'],
  time_in_force: ['Lasts', 'gtc: until cancelled. ioc: fills at once or not at all. alo: only joins the book.'],
  token_address: ['Token'],
  to: ['To'],
  from: ['From'],
  spender: ['Allowed account'],
  mint_authority: ['May mint more'],
  freeze_authority: ['May freeze'],
  max_supply: ['Most there can be'],
  initial_supply: ['Made at the start'],
  fee_total: ['Trading fee', 'Paid to the pool’s liquidity providers, in the token given.'],
  source: ['Filled by'],
  pool_id: ['Pool'],
  order_id: ['Order'],
  trigger: ['Waits for its price'],
  subaccount: ['Sub-account'],
  direction: ['Direction'],
  collection: ['Collection'],
  token_id: ['Item'],
  validator: ['Validator'],
  stake_amount: ['Stake'],
}
const labelOf = (k: string) => WORDS[k]?.[0] ?? k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ')
const VENUES: Record<string, string> = { auto: 'Best price', amm: 'Liquidity pool', clob: 'Order book', book: 'Order book' }
const ORDER_TYPES: Record<string, string> = { limit: 'Limit', market: 'Market', stop_loss: 'Stop loss', take_profit: 'Take profit', oco: 'Take profit and stop loss' }

/** One value of an operation, shown as what it is: an account, an asset, a pair, an amount. */
export function ParamValue({ k, v }: { k: string; v: unknown }): ReactNode {
  const tokens = useTokenMap()
  if (v === null || v === undefined || v === '') return <span className="text-muted-foreground">None</span>
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (typeof v === 'string') {
    if (k === 'venue' || k === 'source') return VENUES[v] ?? v
    if (k === 'order_type') return ORDER_TYPES[v] ?? v
    if (k === 'side') return <span className={v === 'sell' ? 'text-ask' : 'text-bid'}>{v === 'sell' ? 'Sell' : 'Buy'}</span>
    if (/token|asset|pair|path/.test(k) && isNativeAsset(v)) return 'QRDX'
    if (v.includes(':') && /pair|market/.test(k)) return v.split(':').map((a, i) => <span key={i}>{i > 0 && ' / '}<Asset id={a} /></span>)
    const account: boolean = isAccountAddress(v)
    if (account) return tokens.has(v.toLowerCase()) ? <Asset id={v} /> : <AddressLink address={v} />
    if (/^-?\d+(\.\d+)?$/.test(v)) return <span title={v}>{fmtNum(v, 10)}</span>
    if (v.length > 40)
      return (
        <span className="inline-flex items-start gap-1">
          <span className="break-all font-mono text-xs">{v}</span>
          <CopyButton value={v} />
        </span>
      )
    return v
  }
  if (typeof v === 'number') return /deadline|expires|_at$/.test(k) && v > 1e9 ? new Date(v * 1000).toLocaleString() : v.toLocaleString('en-US')
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v.map((a, i) => <span key={i}>{i > 0 && ' → '}<ParamValue k={k} v={a} /></span>)
  return <code className="break-all text-xs">{JSON.stringify(v)}</code>
}

/** What each amount of an operation is counted in, from the assets it names. */
export function unitsOf(op: string | null | undefined, p: P): Record<string, string | string[]> {
  const str = (v: unknown) => (typeof v === 'string' ? v : null)
  const path = Array.isArray(p.path) ? (p.path as string[]) : null
  const inn = path?.[0] ?? str(p.token_in)
  const out = path?.[path.length - 1] ?? str(p.token_out)
  if (op === 'SWAP' && inn && out) return { amount_in: inn, amount_out: out, min_amount_out: out, fee_total: inn, price: [inn, out] }
  const [base, quote] = (str(p.pair) ?? '').split(':')
  if (base && quote) return { amount: base, price: [quote, base], trigger_price: [quote, base], tp_price: [quote, base], tp_limit: [quote, base], sl_price: [quote, base] }
  const token = str(p.token_address)
  return token ? { amount: token } : {}
}

const ORDER = Object.keys(WORDS)
const rank = (k: string) => (ORDER.indexOf(k) + 1 || 999)

export function ParamRows({ params, skip = [], units = {} }: { params: P; skip?: string[]; units?: Record<string, string | string[]> }) {
  return Object.entries(params)
    .filter(([k]) => !skip.includes(k))
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([k, v]) => {
      const unit = units[k]
      return (
        <Row key={k} k={labelOf(k)} hint={WORDS[k]?.[1]} wrap={typeof v === 'string' && v.length > 60}>
          <ParamValue k={k} v={v} />
          {unit && v != null && v !== '' && (
            <span className="text-muted-foreground">
              {' '}
              {Array.isArray(unit) ? (
                <>
                  <Asset id={unit[0]} /> each
                </>
              ) : (
                <Asset id={unit} />
              )}
            </span>
          )}
        </Row>
      )
    })
}

/** Several operations signed as one: each with its own parameters and what came of it. */
export function BatchSteps({ actions, results }: { actions: { op?: string; params?: P }[]; results: P[] }) {
  return (
    <ol>
      {actions.map((a, i) => {
        const r = results[i]
        return (
          <li key={i} className="border-b last:border-b-0">
            <div className="flex items-center gap-3 px-4 pb-1 pt-4 sm:px-5">
              <span className="num flex h-6 w-6 items-center justify-center rounded-full border border-foreground/20 text-[11px]">{i + 1}</span>
              <span className="text-[13.5px] font-medium">{opName(a.op ?? '')}</span>
              {typeof r?.status === 'string' && <Pill>{r.status}</Pill>}
              {r?.trigger === true && <Pill>waiting for its price</Pill>}
            </div>
            <ParamRows params={{ ...(a.params ?? {}), ...(typeof r?.order_id === 'string' ? { order_id: r.order_id } : {}) }} units={unitsOf(a.op, a.params ?? {})} />
          </li>
        )
      })}
    </ol>
  )
}

export function Hex({ value }: { value: string }) {
  return (
    <div className="relative">
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg border bg-foreground/[0.025] p-3 pr-10 font-mono text-[11px] leading-relaxed">{value}</pre>
      <CopyButton value={value} className="absolute right-3 top-3" />
    </div>
  )
}

const Args = ({ args }: { args: DecodedArg[] }) => (
  <>
    {args.map((a) => (
      <Row key={a.name} k={labelOf(a.name)}>
        {a.type === 'address' ? <AddressLink address={a.value} /> : a.type === 'number' && a.value.length > 12 ? <span title={`${a.value} in the contract’s smallest unit`}>{fmtNum(formatUnits(BigInt(a.value), 18), 6)} <span className="text-muted-foreground">at 18 decimals</span></span> : a.value}
      </Row>
    ))}
  </>
)

/** A contract call: its input read as words when it is a common one, and the events it left. */
export function ContractDetails({ tx, receipt }: { tx: ExplorerTransaction | null; receipt: Record<string, any> | null }) {
  const evm = tx?.evm
  const contract = tx?.contract as Record<string, any> | undefined
  const input: string = evm?.input ?? contract?.input ?? '0x'
  const call = readCall(input)
  const logs: any[] = receipt?.logs ?? contract?.receipt?.logs ?? []
  const created = evm?.createdContract ?? receipt?.contractAddress ?? contract?.receipt?.contractAddress
  return (
    <>
      {call && (
        <Panel title={<>Called <span className="font-mono">{call.name}</span></>}>
          {call.args.length ? <Args args={call.args} /> : <p className="px-5 py-4 text-[13px] text-muted-foreground">It takes no arguments.</p>}
        </Panel>
      )}
      {(created || evm || contract?.nonce || contract?.gas || input !== '0x') && (
      <Panel title={created ? 'Creating the contract' : input !== '0x' ? 'The call' : 'How it was sent'}>
        {created && (
          <Row k="Created the contract">
            <AddressLink address={created} copy />
          </Row>
        )}
        {evm && (
          <>
            <Row k="Transaction type">{evm.type === 2 ? 'EIP-1559' : evm.type === 1 ? 'EIP-2930' : 'Legacy'}</Row>
            <Row k="Chain">{evm.chainId != null ? evm.chainId.toString() : 'Any (signed without one)'}</Row>
            <Row k="Nonce" hint="How many transactions the account had sent before this one.">{evm.nonce.toString()}</Row>
            <Row k="Gas limit" hint="The most work it was allowed to do.">{evm.gasLimit.toLocaleString('en-US')}</Row>
            <Row k={evm.type === 2 ? 'Most per gas' : 'Gas price'}>{formatUnits(evm.gasPrice, 9)} gwei</Row>
            {evm.maxPriorityFeePerGas != null && <Row k="Tip per gas">{formatUnits(evm.maxPriorityFeePerGas, 9)} gwei</Row>}
          </>
        )}
        {contract && (
          <>
            {contract.nonce && <Row k="Nonce">{parseInt(contract.nonce, 16)}</Row>}
            {contract.gas && <Row k="Gas limit">{parseInt(contract.gas, 16).toLocaleString('en-US')}</Row>}
          </>
        )}
        {input !== '0x' && (
          <div className="px-4 py-4 sm:px-5">
            <p className="mb-2 text-xs text-muted-foreground">Input data</p>
            <Hex value={input} />
          </div>
        )}
        {evm?.raw && (
          <div className="border-t px-4 py-4 sm:px-5">
            <p className="mb-2 text-xs text-muted-foreground">As it was signed</p>
            <Hex value={evm.raw} />
          </div>
        )}
      </Panel>
      )}
      {logs.length > 0 && (
        <Panel title={`Events (${logs.length})`}>
          {logs.map((log, i) => {
            const e = readEvent(log.topics ?? [], log.data ?? '0x')
            return (
              <div key={i} className="border-b py-2 last:border-b-0">
                <div className="flex items-center gap-2 px-4 py-2 text-[13px] sm:px-5">
                  <span className="font-medium">{e?.name ?? 'Event'}</span>
                  <span className="text-muted-foreground">from</span>
                  <AddressLink address={log.address} />
                </div>
                {e ? (
                  <Args args={e.args} />
                ) : (
                  <div className="space-y-1 px-4 pb-2 font-mono text-[11px] text-muted-foreground sm:px-5">
                    {(log.topics ?? []).map((t: string, j: number) => (
                      <p key={j} className="break-all">
                        {j}: {t}
                      </p>
                    ))}
                    {log.data && log.data !== '0x' && <p className="break-all">{log.data}</p>}
                  </div>
                )}
              </div>
            )
          })}
        </Panel>
      )}
    </>
  )
}

/** A native QRDX transfer: the earlier payments it spends, and where the coins went. */
export function NativeDetails({ tx }: { tx: ExplorerTransaction }) {
  const n = tx.native!
  if (n.kind === 'genesis')
    return (
      <Panel title="From the first block">
        <Row k="Kind">{n.genesisType}</Row>
        {n.label && <Row k="Label">{n.label}</Row>}
        {n.category && <Row k="Category">{n.category}</Row>}
        {n.controller && (
          <Row k="Controlled by">
            <AddressLink address={n.controller} copy />
          </Row>
        )}
      </Panel>
    )
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {n.kind === 'transfer' && (
        <Panel title={`Spends ${n.inputs.length} earlier payment${n.inputs.length === 1 ? '' : 's'}`}>
          {n.inputs.map((i) => (
            <Row key={`${i.txHash}:${i.index}`} k={<TxLink hash={i.txHash} />}>
              output {i.index}
            </Row>
          ))}
          {n.message && <Row k="Message">{n.message}</Row>}
          <Row k="Signatures">{n.signatureCount}</Row>
        </Panel>
      )}
      <Panel title={`Pays ${n.outputs.length} output${n.outputs.length === 1 ? '' : 's'}`}>
        {n.outputs.map((o, i) => (
          <Row key={i} k={<AddressLink address={o.address} className="text-foreground" />}>
            {fmtNum(formatUnits(o.amount, NATIVE_DECIMALS), 6)} QRDX{o.address === tx.from && <span className="ml-1.5 text-muted-foreground">change</span>}
          </Row>
        ))}
      </Panel>
    </div>
  )
}

