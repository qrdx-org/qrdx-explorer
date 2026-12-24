import { formatDuration, formatMs } from '@/lib/format'
import { fmtNum } from '@/lib/num'
import { epochMs, type ChainSpec, type SlotClock } from '@/lib/qrdx/consensus'

type Unit = 'ms' | 'slots' | 'epochs' | 'blocks' | 'seconds' | 'bps' | 'qrdx' | 'wei' | 'height' | 'count' | 'list' | 'text'
export const GROUPS = ['Blocks', 'Staking', 'Governance', 'Perpetuals', 'Exchange', 'Bridge', 'System', 'Other'] as const
export type Group = (typeof GROUPS)[number]

/** What each chain-spec parameter is, and how to read its value. */
const PARAMS: Record<string, { label: string; unit: Unit; group: Group }> = {
  SLOT_DURATION_MS: { label: 'A slot lasts', unit: 'ms', group: 'Blocks' },
  SLOTS_PER_EPOCH: { label: 'Slots in an epoch', unit: 'slots', group: 'Blocks' },
  MIN_VALIDATORS: { label: 'Fewest validators', unit: 'count', group: 'Blocks' },
  UNBONDING_PERIOD_EPOCHS: { label: 'Stake can be punished after leaving for', unit: 'epochs', group: 'Staking' },
  ACTIVATION_DELAY_EPOCHS: { label: 'New stake counts after', unit: 'epochs', group: 'Staking' },
  WITHDRAWAL_DELAY_EPOCHS: { label: 'Then paid out after', unit: 'epochs', group: 'Staking' },
  STAKING_REWARD_RATE_BPS: { label: 'Staking pays, a year', unit: 'bps', group: 'Staking' },
  ORACLE_REPORTERS: { label: 'Price reporters', unit: 'list', group: 'Perpetuals' },
  PERP_VAULT_LOCKUP_SECONDS: { label: 'Backstop deposits stay for', unit: 'seconds', group: 'Perpetuals' },
  PERP_VAULT_SEEDERS: { label: 'Who may seed the backstop', unit: 'list', group: 'Perpetuals' },
  PERP_COLLATERAL_TOKEN: { label: 'Collateral', unit: 'text', group: 'Perpetuals' },
  PERP_QUOTE: { label: 'Priced in', unit: 'text', group: 'Perpetuals' },
  PERP_ORACLE_VOTE_MAX_AGE: { label: 'A price vote counts for', unit: 'seconds', group: 'Perpetuals' },
  PERP_ORACLE_STALE_SECONDS: { label: 'A price is too old after', unit: 'seconds', group: 'Perpetuals' },
  PERP_FUNDING_INTERVAL_SECONDS: { label: 'Funding is paid every', unit: 'seconds', group: 'Perpetuals' },
  PERP_MARKET_LISTING_FEE: { label: 'Listing a market costs', unit: 'qrdx', group: 'Perpetuals' },
  BRIDGE_ASSETS: { label: 'Bridged assets', unit: 'list', group: 'Bridge' },
  EXCHANGE_MIN_GAS_PRICE_WEI: { label: 'Lowest gas price', unit: 'wei', group: 'Exchange' },
  TICKER_AUCTION_SECONDS: { label: 'A ticker’s price falls for', unit: 'seconds', group: 'Exchange' },
  TICKER_MIN_PRICE: { label: 'A ticker costs at least', unit: 'qrdx', group: 'Exchange' },
  TICKER_OPENING_PRICE: { label: 'The first ticker costs', unit: 'qrdx', group: 'Exchange' },
  GOV_VOTING_PERIOD_BLOCKS: { label: 'A vote is open for', unit: 'blocks', group: 'Governance' },
  GOV_TIMELOCK_BLOCKS: { label: 'Then waits for', unit: 'blocks', group: 'Governance' },
  GOV_EXECUTION_WINDOW_BLOCKS: { label: 'Then must be done within', unit: 'blocks', group: 'Governance' },
  GOV_APPROVAL_THRESHOLD_BPS: { label: 'Needs a yes from', unit: 'bps', group: 'Governance' },
  GOV_VETO_THRESHOLD_QRDX: { label: 'Stopped by a veto of', unit: 'qrdx', group: 'Governance' },
  GOV_FORK_APPROVAL_LEAD_BLOCKS: { label: 'Upgrades approved ahead by', unit: 'blocks', group: 'Governance' },
  SYSTEM_WALLET_MASTER_SUNSET_HEIGHT: { label: 'Master key ends at', unit: 'height', group: 'System' },
}

function valueOf(unit: Unit, value: unknown, clock: SlotClock | null, blockMs: number | null): { main: string; sub?: string } {
  const n = Number(value)
  const c = (x: number) => x.toLocaleString('en-US')
  switch (unit) {
    case 'ms':
      return { main: formatMs(n) }
    case 'slots':
      return { main: c(n), sub: clock ? `${formatMs(n * clock.slotMs)} in all` : undefined }
    case 'epochs':
      return { main: `${c(n)} epochs`, sub: clock ? formatDuration((n * epochMs(clock)) / 1000) : undefined }
    case 'blocks':
      return { main: `${c(n)} blocks`, sub: blockMs ? `about ${formatDuration((n * blockMs) / 1000)}` : undefined }
    case 'seconds':
      return { main: formatDuration(n), sub: n >= 120 ? `${c(n)} seconds` : undefined }
    case 'bps':
      return { main: `${(n / 100).toFixed(2)}%`, sub: `${c(n)} basis points` }
    case 'qrdx':
      return { main: `${fmtNum(n, 4)} QRDX` }
    case 'wei':
      return { main: `${fmtNum(n / 1e9, 4)} Gwei`, sub: `${c(n)} wei` }
    case 'height':
      return { main: `block ${c(n)}` }
    case 'count':
      return { main: c(n) }
    case 'list':
      return { main: Array.isArray(value) ? (value.length ? value.map(String).join(', ') : 'None') : String(value) || 'None' }
    default:
      return { main: String(value) || 'None' }
  }
}

export interface ParamRow {
  key: string
  label: string
  group: Group
  main: string
  sub?: string
}

const plain = (key: string) => key.charAt(0) + key.slice(1).toLowerCase().replace(/_/g, ' ')

/** Every rule in the chain's spec, in words where they are known and under its own name where not. */
export function paramRows(spec: ChainSpec, clock: SlotClock | null, blockMs: number | null): ParamRow[] {
  return Object.entries(spec.params)
    .map(([key, v]): ParamRow => {
      const p = PARAMS[key]
      return p ? { key, label: p.label, group: p.group, ...valueOf(p.unit, v, clock, blockMs) } : { key, label: plain(key), group: 'Other', main: typeof v === 'object' ? JSON.stringify(v) : String(v) }
    })
    .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group))
}
