import { assetSymbol, type IndexedTx, type NativeToken } from '@/lib/qrdx/indexed'
import { fmtNum } from '@/lib/num'
import { opName } from '@/lib/ops'

/**
 * A transaction told in a few words: "swapped 1,000 USDC for 1.14 QRDX". Built only from what the node
 * reports (the signed parameters, and what came of them); a part it does not report is left out, never
 * guessed.
 */
export type Piece = string | { address: string } | { amount: string; asset: string | null } | { pair: string } | { token: string }

type P = Record<string, unknown>
const s = (v: unknown): string | null => (typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : null)

function one(op: string, p: P, detail: P, t: Partial<IndexedTx>): Piece[] {
  const failed = t.status === 'failed'
  const amount = (v: unknown, asset: unknown): Piece[] => (s(v) ? [{ amount: s(v)!, asset: s(asset) }] : [])
  const to = (v: unknown): Piece[] => (s(v) ? ['to', { address: s(v)! }] : [])
  const verb = (done: string, tried: string) => (failed ? `tried to ${tried}` : done)
  switch (op) {
    case 'SWAP': {
      const path = Array.isArray(p.path) ? (p.path as string[]) : null
      const inn = path?.[0] ?? p.token_in
      const out = path?.[path.length - 1] ?? p.token_out
      const got = failed ? null : s(detail.amount_out)
      return [verb('swapped', 'swap'), ...amount(p.amount_in ?? t.amount, inn), 'for', got ? { amount: got, asset: s(out) } : { token: s(out) ?? 'QRDX' }]
    }
    case 'PLACE_ORDER': {
      const base = s(p.pair)?.split(':')[0] ?? null
      const quote = s(p.pair)?.split(':')[1] ?? null
      const type = s(p.order_type)
      const side = p.side === 'sell' ? 'sell' : 'buy'
      const name = type === 'stop_loss' ? 'a stop loss' : type === 'take_profit' ? 'a take profit' : type === 'oco' ? 'a take profit and stop loss' : `a ${type === 'market' ? 'market' : 'limit'} order`
      const at = s(p.trigger_price && type !== 'limit' ? p.trigger_price : p.price)
      return [verb('placed', 'place'), `${name} to ${side}`, ...amount(p.amount, base), ...(at && type !== 'market' ? ['at', { amount: at, asset: quote }] : [])]
    }
    case 'CANCEL_ORDER':
      return [verb('cancelled an order on', 'cancel an order on'), { pair: s(p.pair) ?? '' }]
    case 'MODIFY_ORDER':
      return [verb('changed an order on', 'change an order on'), { pair: s(p.pair) ?? '' }]
    case 'CANCEL_ALL':
      return [verb('cancelled every open order', 'cancel every open order')]
    case 'TOKEN_TRANSFER':
    case 'NFT_TRANSFER':
      if (op === 'NFT_TRANSFER') return [verb('sent', 'send'), `NFT #${s(p.token_id) ?? '?'} of`, { address: s(p.collection) ?? '' }, ...to(p.to)]
      return [verb('sent', 'send'), ...amount(p.amount, p.token_address), ...to(p.to)]
    case 'TOKEN_TRANSFER_FROM':
      return [verb('moved', 'move'), ...amount(p.amount, p.token_address), ...(s(p.from) ? ['from', { address: s(p.from)! }] : []), ...to(p.to)]
    case 'TOKEN_DEPLOY':
      return [verb('launched the token', 'launch the token'), `${s(p.symbol) ?? ''}${s(p.name) ? ` (${s(p.name)})` : ''}`]
    case 'TOKEN_MINT':
      return [verb('minted', 'mint'), ...amount(p.amount, p.token_address), ...to(p.to)]
    case 'TOKEN_BURN':
      return [verb('burned', 'burn'), ...amount(p.amount, p.token_address)]
    case 'TOKEN_APPROVE':
      return [verb('let', 'let'), { address: s(p.spender) ?? '' }, 'spend up to', ...amount(p.amount, p.token_address)]
    case 'CREATE_POOL':
      return [verb('opened a pool for', 'open a pool for'), { pair: `${s(p.token0) ?? ''}:${s(p.token1) ?? ''}` }]
    case 'ADD_LIQUIDITY':
      return [verb('added liquidity to a pool', 'add liquidity to a pool')]
    case 'REMOVE_LIQUIDITY':
      return [verb('took liquidity out of a pool', 'take liquidity out of a pool')]
    case 'PERP_DEPOSIT':
      return [verb('moved', 'move'), ...amount(p.amount, null), 'of collateral into perps']
    case 'PERP_WITHDRAW':
      return [verb('took', 'take'), ...amount(p.amount, null), 'of collateral out of perps']
    case 'PERP_ORDER':
      return [verb('placed an order to', 'place an order to'), `${p.side === 'sell' ? 'sell' : 'buy'} ${fmtNum(s(p.size))} ${s(p.market_id) ?? ''}`, ...(s(p.price) ? [`at ${fmtNum(s(p.price))}`] : [])]
    case 'PERP_TRIGGER':
      return [verb('set', 'set'), `a ${p.kind === 'tp' ? 'take profit' : 'stop loss'} on ${s(p.market_id) ?? 'a perp'} at ${fmtNum(s(p.trigger_price))}`]
    case 'PERP_SET_LEVERAGE':
      return [verb('set', 'set'), `${s(p.leverage) ?? '?'}× leverage on ${s(p.market_id) ?? 'a perp'}`]
    case 'STAKE_DELEGATE':
      return [verb('delegated', 'delegate'), ...amount(p.amount, 'QRDX'), ...to(p.validator)]
    case 'STAKE_UNDELEGATE':
      return [verb('took back stake from', 'take back stake from'), { address: s(p.validator) ?? '' }]
    case 'STAKE_DEPOSIT':
      return [verb('staked', 'stake'), ...amount(p.stake_amount, 'QRDX'), 'as a validator']
    case 'VAULT_DEPOSIT':
      return [verb('put', 'put'), ...amount(p.amount, null), 'into', ...(s(p.vault) ? [{ address: s(p.vault)! }] : ['the backstop vault'])]
    case 'VAULT_WITHDRAW':
      return [verb('withdrew from', 'withdraw from'), ...(s(p.vault) ? [{ address: s(p.vault)! }] : ['the backstop vault'])]
    case 'VAULT_CREATE':
      return [verb('opened the vault', 'open the vault'), s(p.name) ?? '']
    case 'AGENT_APPROVE':
      return [verb('let', 'let'), { address: s(p.agent) ?? '' }, `trade for it${s(p.name) ? ` as “${s(p.name)}”` : ''}`]
    case 'AGENT_REVOKE':
      return [verb('stopped', 'stop'), { address: s(p.agent) ?? '' }, 'trading for it']
    case 'SUBACCOUNT_CREATE':
      return [verb('opened a sub-account', 'open a sub-account'), s(p.name) ? `called “${s(p.name)}”` : '']
    case 'SUBACCOUNT_TRANSFER':
      return [verb('moved', 'move'), ...amount(p.amount, p.asset), p.direction === 'from_sub' ? 'from' : 'to', { address: s(p.subaccount) ?? '' }]
    case 'QNS_REGISTER':
      return [verb('registered the name', 'register the name'), s(p.name) ?? '']
    case 'QNS_SET_PRIMARY':
      return [verb('made', 'make'), s(p.name) || 'no name', 'its main name']
    case 'NFT_MINT':
      return [verb('minted an NFT of', 'mint an NFT of'), { address: s(p.collection) ?? '' }, ...to(p.to)]
    case 'NFT_CREATE_COLLECTION':
      return [verb('created the NFT collection', 'create the NFT collection'), s(p.name) ?? '']
    case 'GOV_VOTE':
      return [verb('voted', 'vote'), `${p.support ? 'for' : 'against'} proposal ${s(p.proposal_id) ?? ''}`]
    case 'GOV_PROPOSE':
      return [verb('made a proposal', 'make a proposal')]
    case 'BRIDGE_WITHDRAW':
      return [verb('sent', 'send'), ...amount(p.amount, p.token_address), 'across the bridge', ...(s(p.to) ? [`to ${s(p.to)}`] : [])]
    case 'ORACLE_VOTE': {
      const prices = Object.entries((p.prices ?? {}) as P).filter(([k]) => !k.includes(':'))
      return ['reported prices:', prices.map(([k, v]) => `${k} ${fmtNum(s(v))}`).join(', ')]
    }
    case 'BATCH': {
      const actions = Array.isArray(p.actions) ? (p.actions as { op?: string }[]) : []
      const names = [...new Set(actions.map((a) => opName(a.op ?? '').toLowerCase()))]
      return [verb('ran', 'run'), `${actions.length} actions as one: ${names.join(', ')}`]
    }
    default:
      return []
  }
}

/** What the sender did, without the sender: "swapped", an amount, "for", an amount. */
export function tell(t: IndexedTx): Piece[] {
  const detail = (t.detail ?? {}) as P
  const p = (detail.params ?? {}) as P
  const told = t.kind === 'exchange' && t.op ? one(t.op, p, detail, t) : []
  if (told.length) return told.filter((x) => x !== '')
  const failed = t.status === 'failed'
  if (t.kind === 'coinbase') return ['earned', { amount: t.amount ?? '0', asset: 'QRDX' }, 'for making the block']
  if (t.kind === 'genesis') return ['received', { amount: t.amount ?? '0', asset: 'QRDX' }, 'at genesis']
  if (t.kind === 'evm' && detail.contract_address) return [failed ? 'tried to create a contract' : 'created the contract', ...(failed ? [] : [{ address: String(detail.contract_address) }])]
  if (t.kind === 'evm' && t.op && t.op !== 'TRANSFER' && t.target) return [failed ? 'tried to call' : 'called', { address: t.target }, ...(Number(t.amount) > 0 ? ['with', { amount: t.amount!, asset: 'QRDX' } as Piece] : [])]
  if (t.amount && t.target) return [failed ? 'tried to send' : 'sent', { amount: t.amount, asset: t.asset ?? 'QRDX' }, 'to', { address: t.target }]
  return [`${failed ? 'tried: ' : 'ran '}${opName(t.op ?? t.kind).toLowerCase()}`]
}

/** The story as plain text, for titles, search results and notes. */
export function tellText(t: IndexedTx, tokens: Map<string, NativeToken>, short: (a: string) => string): string {
  return tell(t)
    .map((x) =>
      typeof x === 'string'
        ? x
        : 'amount' in x
          ? `${fmtNum(x.amount)}${x.asset ? ` ${assetSymbol(x.asset, tokens)}` : ''}`
          : 'pair' in x
            ? x.pair.split(':').map((a) => assetSymbol(a, tokens)).join('/')
            : 'token' in x
              ? assetSymbol(x.token, tokens)
              : short(x.address)
    )
    .join(' ')
}
