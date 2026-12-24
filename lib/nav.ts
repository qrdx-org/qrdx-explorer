/** The site's pages, in one list: the header, the phone menu, the footer, the search and the keyboard all read it. */
export interface PageLink {
  href: string
  label: string
  text: string
  /** Pressed after "g": go to this page. */
  key: string
  /** Paths that belong to this page. */
  match: string[]
  group: 'main' | 'network'
  /** Other words people look for it by. */
  words?: string
}

export const PAGES: PageLink[] = [
  { href: '/blocks', label: 'Blocks', text: 'Every block, as it is made', key: 'b', match: ['/blocks', '/block/'], group: 'main', words: 'height latest tape' },
  { href: '/transactions', label: 'Transactions', text: 'What people are doing right now', key: 't', match: ['/transactions', '/tx/'], group: 'main', words: 'activity history swaps transfers' },
  { href: '/addresses', label: 'Accounts', text: 'Your starred accounts, holders and the protocol’s own', key: 'a', match: ['/addresses'], group: 'main', words: 'addresses rich list holders wallets starred' },
  { href: '/tokens', label: 'Tokens', text: 'Prices, supply and who controls them', key: 'k', match: ['/tokens'], group: 'main', words: 'coins usdc price market cap' },
  { href: '/trading', label: 'Markets', text: 'Perpetuals, traders, vaults and tickers', key: 'm', match: ['/trading'], group: 'main', words: 'trading perps leaderboard vaults ticker auction' },
  { href: '/nfts', label: 'NFTs', text: 'Collections and everything in them', key: 'n', match: ['/nfts'], group: 'main', words: 'collections art' },
  { href: '/validators', label: 'Validators', text: 'Who makes the blocks, and what staking pays', key: 'v', match: ['/validators'], group: 'network', words: 'staking delegate stake apr rewards' },
  { href: '/consensus', label: 'Consensus', text: 'Slots, epochs and finality, live', key: 'c', match: ['/consensus'], group: 'network', words: 'finality epoch slot parameters forks upgrade' },
  { href: '/governance', label: 'Governance', text: 'Proposals, votes and the rules', key: 'o', match: ['/governance'], group: 'network', words: 'vote proposal veto treasury committee' },
  { href: '/bridge', label: 'Bridge', text: 'Deposits, withdrawals and safeguards', key: 'r', match: ['/bridge'], group: 'network', words: 'ethereum withdraw deposit doomsday' },
  { href: '/network', label: 'Node', text: 'Health, speed and state of the node you read', key: 's', match: ['/network'], group: 'network', words: 'network status peers rpc health latency' },
]

export const pageOf = (path: string) => PAGES.find((p) => p.match.some((m) => (m.endsWith('/') ? path.startsWith(m) : path === m || path.startsWith(`${m}/`))))

export const LINKS = {
  trade: 'https://trade.qrdx.org',
  wallet: 'https://wallet.qrdx.org',
  website: 'https://qrdx.org',
  whitepaper: 'https://qrdx.org/whitepaper',
  docs: 'https://docs.qrdx.org/docs',
  guide: 'https://docs.qrdx.org/docs/guides/explorer',
  nodeApi: 'https://docs.qrdx.org/docs/reference/rest',
  tradeApi: 'https://docs.qrdx.org/docs/build/trade-api',
  script: 'https://docs.qrdx.org/docs/scripting',
  source: 'https://github.com/qrdx-org/qrdx-explorer',
}
