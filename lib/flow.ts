import type { IndexedTx } from '@/lib/qrdx/indexed'

/**
 * What moved in a transaction, and between whom: what the sender gave, and what came back. Built from
 * the signed parameters and the receipt; null where nothing moved (a cancelled order, a setting) or the
 * node does not say.
 */
export type Party = { address: string; role: string } | { label: string; role: string }
export interface Leg {
  amount: string
  asset: string | null
}
export interface Flow {
  from: Party
  to: Party
  out: Leg[]
  back: Leg[]
  /** Assets passed through on the way, when more than the two ends. */
  route?: string[]
}

type P = Record<string, unknown>
const s = (v: unknown): string | null => (typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : null)

export interface Fill {
  market: string
  venue: string | null
  price: string
  amount: string
  quote_amount: string | null
  side: string | null
  maker: string | null
  taker: string | null
}

export function fillsOf(data: P | undefined): Fill[] {
  const list = Array.isArray(data?.fills) ? (data.fills as P[]) : []
  return list.map((f) => ({ market: s(f.market) ?? '', venue: s(f.venue), price: s(f.price) ?? '', amount: s(f.amount) ?? '', quote_amount: s(f.quote_amount), side: s(f.side), maker: s(f.maker), taker: s(f.taker) }))
}

export function flowOf(t: IndexedTx, data?: P): Flow | null {
  const detail = (t.detail ?? {}) as P
  const p = (detail.params ?? {}) as P
  const me: Party = { address: t.sender ?? '', role: 'Sender' }
  const leg = (amount: unknown, asset: unknown): Leg[] => (s(amount) ? [{ amount: s(amount)!, asset: s(asset) }] : [])
  const to = (address: unknown, role: string): Party | null => (s(address) ? { address: s(address)!, role } : null)
  const simple = (other: Party | null, out: Leg[], back: Leg[] = []): Flow | null => (other && (out.length || back.length) && t.sender ? { from: me, to: other, out, back } : null)
  if (t.kind === 'coinbase') return t.target && t.amount ? { from: { label: 'New QRDX', role: 'Block reward' }, to: { address: t.target, role: 'Validator' }, out: [{ amount: t.amount, asset: 'QRDX' }], back: [] } : null
  if (t.kind === 'genesis') return t.target && t.amount ? { from: { label: 'The first block', role: 'Genesis' }, to: { address: t.target, role: 'Received' }, out: [{ amount: t.amount, asset: 'QRDX' }], back: [] } : null
  if (t.kind === 'evm' || t.kind === 'transfer') {
    const other = to(t.target, t.kind === 'evm' && t.op !== 'TRANSFER' ? 'Contract' : 'Recipient')
    return t.amount && Number(t.amount) > 0 ? simple(other, [{ amount: t.amount, asset: t.asset ?? 'QRDX' }]) : null
  }
  const fills = fillsOf(data)
  const makers = [...new Set(fills.map((f) => f.maker).filter((m): m is string => !!m))]
  switch (t.op) {
    case 'SWAP': {
      const path = Array.isArray(p.path) ? (p.path as string[]) : null
      const inn = path?.[0] ?? s(p.token_in)
      const out = path?.[path.length - 1] ?? s(p.token_out)
      const venue: Party = makers.length === 1 ? { address: makers[0], role: fills[0].venue === 'amm' ? 'Pool' : 'Other side' } : makers.length > 1 ? { label: `${makers.length} pools and orders`, role: 'Filled by' } : { label: 'Pools and order book', role: 'Market' }
      const got = t.status === 'failed' ? null : (s(data?.amount_out) ?? s(detail.amount_out))
      return simple(venue, leg(p.amount_in ?? t.amount, inn), leg(got, out)) && { from: me, to: venue, out: leg(p.amount_in ?? t.amount, inn), back: leg(got, out), route: path && path.length > 2 ? path : undefined }
    }
    case 'PLACE_ORDER': {
      if (!fills.length) return null
      const [base, quote] = (s(p.pair) ?? ':').split(':')
      const sum = (k: 'amount' | 'quote_amount') => fills.reduce((n, f) => n + Number(f[k] ?? 0), 0)
      const other: Party = makers.length === 1 ? { address: makers[0], role: 'Other side' } : { label: `${fills.length} orders`, role: 'Filled by' }
      const b = [{ amount: String(sum('amount')), asset: base }]
      const q = [{ amount: String(sum('quote_amount')), asset: quote }]
      return p.side === 'sell' ? simple(other, b, q) : simple(other, q, b)
    }
    case 'TOKEN_TRANSFER':
      return simple(to(p.to, 'Recipient'), leg(p.amount, p.token_address))
    case 'TOKEN_TRANSFER_FROM':
      return s(p.from) && s(p.to) ? { from: { address: s(p.from)!, role: 'Owner' }, to: { address: s(p.to)!, role: 'Recipient' }, out: leg(p.amount, p.token_address), back: [] } : null
    case 'TOKEN_MINT':
      return s(p.to) ? { from: { label: 'New supply', role: 'Minted' }, to: { address: s(p.to)!, role: 'Recipient' }, out: leg(p.amount, p.token_address), back: [] } : null
    case 'TOKEN_BURN':
      return simple({ label: 'Gone for good', role: 'Burned' }, leg(p.amount, p.token_address))
    case 'STAKE_DELEGATE':
      return simple(to(p.validator, 'Validator'), leg(p.amount, 'QRDX'))
    case 'STAKE_DEPOSIT':
      return simple({ label: 'Its own validator', role: 'Staked' }, leg(p.stake_amount, 'QRDX'))
    case 'SUBACCOUNT_TRANSFER': {
      const sub = to(p.subaccount, 'Sub-account')
      return p.direction === 'from_sub' ? simple(sub, [], leg(p.amount, p.asset)) : simple(sub, leg(p.amount, p.asset))
    }
    case 'VAULT_DEPOSIT':
      return simple(to(p.vault, 'Vault') ?? { label: 'Backstop vault', role: 'Vault' }, leg(p.amount, null))
    case 'PERP_DEPOSIT':
      return simple({ label: 'Perps account', role: 'Collateral' }, leg(p.amount, null))
    case 'PERP_WITHDRAW':
      return simple({ label: 'Perps account', role: 'Collateral' }, [], leg(p.amount, null))
    case 'BRIDGE_WITHDRAW':
      return simple({ label: s(p.to) ?? 'Another chain', role: 'Across the bridge' }, leg(p.amount, p.token_address))
    default:
      return null
  }
}

/** Why a transaction failed, in words; null when the node's own message is the best there is. */
export function whyFailed(error: string | null | undefined): string | null {
  if (!error) return null
  const slip = /Slippage exceeded: got ([\d.]+), minimum ([\d.]+)/i.exec(error)
  if (slip) {
    const short = 1 - Number(slip[1]) / Number(slip[2])
    return `The price moved before it ran. It would have received ${(short * 100).toFixed(short < 0.01 ? 2 : 1)}% less than the least it asked for, so nothing was swapped.`
  }
  if (/insufficient (token )?balance|insufficient funds/i.test(error)) return 'The account did not hold enough when it ran, so nothing moved.'
  if (/nonce/i.test(error)) return 'Another transaction from the same account ran first, so this one no longer fitted.'
  if (/expired|deadline/i.test(error)) return 'It ran later than its sender allowed, so nothing happened.'
  if (/paused|frozen/i.test(error)) return 'The token or its account was stopped at the time, so nothing moved.'
  return null
}
