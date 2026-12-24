/** What the chain's operations are called, in words, and which family each belongs to. */
import type { IndexedTx } from '@/lib/qrdx/indexed'

const OP_LABELS: Record<string, string> = {
  TOKEN_TRANSFER: 'Token transfer',
  TOKEN_TRANSFER_FROM: 'Token transfer',
  TOKEN_DEPLOY: 'Token launch',
  TOKEN_MINT: 'Mint',
  TOKEN_BURN: 'Burn',
  TOKEN_APPROVE: 'Approve',
  TOKEN_SET_AUTHORITY: 'Set authority',
  TOKEN_FREEZE: 'Freeze balance',
  TOKEN_THAW: 'Unfreeze balance',
  TOKEN_UPDATE_METADATA: 'Update token',
  TOKEN_PAUSE: 'Pause token',
  TOKEN_RESUME: 'Resume token',
  SWAP: 'Swap',
  PLACE_ORDER: 'Order',
  CANCEL_ORDER: 'Cancel order',
  MODIFY_ORDER: 'Change order',
  CANCEL_ALL: 'Cancel all',
  BATCH: 'Batch',
  TWAP_ORDER: 'TWAP order',
  TWAP_CANCEL: 'Cancel TWAP',
  CREATE_POOL: 'Create pool',
  REMOVE_POOL: 'Remove pool',
  ADD_LIQUIDITY: 'Add liquidity',
  REMOVE_LIQUIDITY: 'Remove liquidity',
  PERP_ORDER: 'Perp order',
  PERP_CANCEL: 'Cancel perp order',
  PERP_MODIFY: 'Change perp order',
  PERP_TRIGGER: 'Stop / take profit',
  PERP_DEPOSIT: 'Perps deposit',
  PERP_WITHDRAW: 'Perps withdrawal',
  PERP_SET_LEVERAGE: 'Set leverage',
  PERP_ISOLATED_MARGIN: 'Isolated margin',
  SCHEDULE_CANCEL: 'Schedule cancel',
  CREATE_MARKET: 'Create perp market',
  VAULT_CREATE: 'Create vault',
  VAULT_DEPOSIT: 'Vault deposit',
  VAULT_WITHDRAW: 'Vault withdrawal',
  ORACLE_VOTE: 'Oracle vote',
  STAKE_DEPOSIT: 'Stake',
  STAKE_EXIT: 'Unstake',
  STAKE_DELEGATE: 'Delegate',
  STAKE_UNDELEGATE: 'Undelegate',
  STAKE_SET_COMMISSION: 'Set commission',
  GOV_PROPOSE: 'Proposal',
  GOV_VOTE: 'Governance vote',
  GOV_VETO: 'Veto',
  GOV_EXECUTE: 'Execute proposal',
  BRIDGE_WITHDRAW: 'Bridge withdrawal',
  BRIDGE_PROVE_DEPOSIT: 'Prove bridge deposit',
  MIGRATION_CLAIM: 'Migration claim',
  DOOMSDAY_PROVE: 'Doomsday proof',
  GENESIS_ALLOCATION: 'Genesis allocation',
  NFT_CREATE_COLLECTION: 'NFT collection',
  NFT_MINT: 'NFT mint',
  NFT_TRANSFER: 'NFT transfer',
  NFT_BURN: 'NFT burn',
  NFT_APPROVE: 'NFT approval',
  AGENT_APPROVE: 'Approve agent',
  AGENT_REVOKE: 'Revoke agent',
  SUBACCOUNT_CREATE: 'Create sub-account',
  SUBACCOUNT_TRANSFER: 'Sub-account transfer',
  REFERRAL_REGISTER: 'Referral code',
  REFERRAL_JOIN: 'Join referral',
  APPROVE_BUILDER_FEE: 'Approve builder fee',
  ACCOUNT_POLICY: 'Account policy',
  ACCOUNT_RECOVER: 'Back recovery',
  QNS_REGISTER: 'Register name',
  QNS_RENEW: 'Renew name',
  QNS_SET_RECORD: 'Set name record',
  QNS_SET_PRIMARY: 'Set primary name',
  TICKER_CLAIM: 'Claim ticker',
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ').toLowerCase()

export const opName = (op: string) => OP_LABELS[op] ?? sentence(op)

export function opLabel(t: Pick<IndexedTx, 'kind' | 'op'>): string {
  if (t.kind === 'evm') return t.op === 'TRANSFER' ? 'EVM transfer' : t.op ? sentence(t.op) : 'EVM call'
  if (t.op && OP_LABELS[t.op]) return OP_LABELS[t.op]
  if (t.kind === 'transfer') return 'Transfer'
  if (t.kind === 'coinbase') return 'Block reward'
  if (t.kind === 'genesis') return 'Genesis'
  return sentence(t.op ?? t.kind)
}

export type Family = 'trade' | 'move' | 'pool' | 'create' | 'stake' | 'account' | 'evm' | 'vote'
export const FAMILIES: Record<Family, string> = {
  trade: 'Trading',
  move: 'Transfers',
  pool: 'Pools and vaults',
  create: 'Tokens and NFTs',
  stake: 'Staking and votes',
  account: 'Accounts',
  evm: 'Contracts',
  vote: 'Validator prices',
}

/** Which family an operation belongs to, for filters and for its mark. */
export function familyOf(t: Pick<IndexedTx, 'kind' | 'op'>): Family {
  const op = t.op ?? ''
  if (op === 'ORACLE_VOTE') return 'vote'
  if (t.kind === 'evm') return 'evm'
  if (t.kind !== 'exchange' || /^TOKEN_TRANSFER|^NFT_TRANSFER|^SUBACCOUNT_TRANSFER|^PERP_(DEPOSIT|WITHDRAW)|^BRIDGE|^MIGRATION/.test(op)) return 'move'
  if (/^(CREATE_POOL|REMOVE_POOL|ADD_LIQ|REMOVE_LIQ|VAULT)/.test(op)) return 'pool'
  if (/^(TOKEN|NFT|TICKER|CREATE_MARKET)/.test(op)) return 'create'
  if (/^(STAKE|GOV|DOOMSDAY)/.test(op)) return 'stake'
  if (/^(AGENT|ACCOUNT|SUBACCOUNT|QNS|REFERRAL|APPROVE_BUILDER)/.test(op)) return 'account'
  return 'trade'
}
