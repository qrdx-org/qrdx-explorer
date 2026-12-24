# QRDX Explorer

The block explorer for the QRDX chain: blocks, transactions, accounts, validators, and the chain's native tokens and markets, read live from a QRDX node. Next.js 16, React 19, Tailwind CSS v4, lightweight-charts. Themed like [QRDX Trade](https://trade.qrdx.org), qrdx.org and the wallet: monochrome, white on near-black in dark mode and ink on white in light, with colour only for meaning (success and failure, buys and sells, warnings).

## What it shows

- **Home** (`/`): the tape (every slot as it fills), search, what was opened lately, latest blocks and transactions, activity, tokens, finality.
- **Blocks** (`/blocks`, `/block/{n}`): the tape, dragged back in time or opened at a block; go to a number or a time; a live table that can be paused. A block page has its neighbours (← and →), its exact slot time, how settled it is, its transactions, what the validator signed and the decoded header.
- **Transactions** (`/transactions`, `/tx/{hash}`): activity by minute and by kind, both clickable; the list, filtered by kind, failures or validators' price votes. A transaction page says what happened in a sentence, draws what moved between accounts, explains a failure in plain words, follows finality, and keeps every field and the node's raw answer below. A hash that is not on the chain yet is waited for.
- **Accounts** (`/addresses`, `/address/{address}`): accounts active now, the chain's first wallets, the protocol's own. An account page has its worth, activity, holdings, whom it deals with, history (with CSV), NFTs, orders, liquidity, perps positions, and what kind of account it is (validator, sub-account, vault, pool, book, multisig, contract).
- **Tokens** (`/tokens`, `/address/{token}`): prices, supply and what each issuer can still do; a token page has its chart, trades, a converter, its markets and pools.
- **Markets** (`/trading`): spot pairs, perpetuals with every price the validators voted and a what-if calculator, traders, vaults, tickers with a name check.
- **NFTs** (`/nfts`, `/address/{collection}`): collections, items with search, sorting and what is for sale, market events, each NFT's traits and history.
- **Validators** (`/validators`): the set by weight, how much may go offline, a staking calculator, the staking rules.
- **Consensus** (`/consensus`): the slot map, block times, finality, a block/epoch/time converter; every chain-spec parameter with search; upgrades.
- **Governance** (`/governance`, `#proposal-{id}`): proposals with their vote, deadlines and vetoes; the stages at their real lengths; the committee, with a vote to try out.
- **Bridge** (`/bridge`): how coins cross, a deposit by its number, limits, the quantum emergency switch, attested heads, withdrawals.
- **Node** (`/network`): live response times, a REST and JSON-RPC console, health, last run, memory, state hashes, traffic, price sources, peers.

Everywhere: search (`⌘K` or `/`), a card on resting the pointer on any address, transaction or block, `J`/`K`/`Enter` through rows, `G` and a letter to a page, `?` for all keys, stars and private names (kept in the browser, per network), tabs in the URL.

**Wallet linking and profiles**: link QRDX Wallet (the browser extension, or the app on a phone by QR code over QRDX Connect, through trade.qrdx.org's relay). Then claim your address by signing a message, and set a display name, image, bio and links (website, X, Telegram, Discord, GitHub). A token's creator can claim the token and set its image, description and links; QRDX Trade and QRDX Wallet show the image. The explorer never sends transactions. See qrdx-trade [docs/PROFILES.md](https://github.com/qrdx-org/qrdx-trade/blob/main/docs/PROFILES.md).

USD prices are reference data from the QRDX Trade API (`/api/v1/prices`, public index or pool route) and are labelled as such. Everything else comes from the node.

## Networks

| Network | Node API | JSON-RPC | Chain ID |
|---|---|---|---|
| Testnet (default) | `https://test.qrdx.org` | `https://test.qrdx.org/rpc` | 7620 |
| Mainnet | `https://node.qrdx.org` | `https://rpc.qrdx.org` | 1337 |
| Local | `http://127.0.0.1:3007` | `http://127.0.0.1:3007/rpc` | — |

Pick one in the network menu (endpoints are editable). A saved selection from older versions that points at `node.test.qrdx.org` or `rpc.test.qrdx.org` is moved to `test.qrdx.org` automatically.

Links can name the network: `/tx/{hash}?network=testnet`, `/address/{address}?network=mainnet`. The explorer switches to it, remembers it, and drops the parameter from the URL. QRDX Trade links here this way.

### Environment

```env
# Default network: mainnet | testnet | local (default testnet)
NEXT_PUBLIC_QRDX_NETWORK=testnet
# A specific node; shown as Local and used by default
NEXT_PUBLIC_QRDX_NODE_URL=http://127.0.0.1:3007
# The trade site and API for the Local network
NEXT_PUBLIC_QRDX_TRADE_LOCAL_URL=http://127.0.0.1:3100
NEXT_PUBLIC_QRDX_TRADE_LOCAL_API=http://127.0.0.1:3100/api/v1-test
# QRDX Connect relay and profile service (defaults: trade.qrdx.org/api/relay, /api/profiles).
# For local work, run the trade repo's relay (pnpm relay:dev) and point both at it.
NEXT_PUBLIC_QRDX_RELAY_URL=https://trade.qrdx.org/api/relay
NEXT_PUBLIC_QRDX_PROFILES_URL=https://trade.qrdx.org/api/profiles
```

## Development

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build
```

Open the dev server at `localhost`, not `127.0.0.1`: Next 16's dev server rejects the HMR socket from other origins and the page will not hydrate.

### Deploying (Cloudflare Workers)

`pnpm pages:deploy` builds with OpenNext, patches the bundle (`scripts/patch-open-next.mjs`) and deploys. The Worker renders nothing per request:

- Every page is prerendered. Addresses, blocks and transactions are one shell page each (`/address/_`, `/block/_`, `/tx/_`): `next.config.mjs` rewrites `/address/:address` (and the others) to it, and the page reads which address from the URL in the browser (`components/explorer/route-segment.ts`). URLs are unchanged.
- `open-next.config.ts` serves prerendered pages from the Worker's static assets with cache interception, so the Next server is not even loaded for them. A server render cost up to 13 ms of CPU, over the 10 ms limit (Cloudflare error 1102).
- `wrangler.toml` sets `keep_names = false`: with function names kept, esbuild wraps functions in `__name()`, and the theme script next-themes inlines into every page threw "__name is not defined" in the browser.
- The deployed Worker is `worker.ts`: OpenNext's worker, with pages and RSC payloads sent as `Cache-Control: public, max-age=0, must-revalidate` instead of the prerender cache's `s-maxage=31536000, stale-while-revalidate=2592000`. Safari honours stale-while-revalidate: after a deploy it showed its cached copy of a page, whose CSS and JS files no longer existed, and the page loaded with neither (a private tab worked). Build files are immutable and cached for a year (`public/_headers`), and an inline script in the layout reloads the page once if a build file still fails to load.

A page that crashes shows the error and offers to try again or reset what the explorer saved in the browser (`app/error.tsx`, `app/global-error.tsx`, `lib/recovery.ts`); after a deploy, a page still on the old build reloads once.

## Node integration

The explorer reads the node's REST API (rate-limited per endpoint in `lib/qrdx/client.ts`), its JSON-RPC, and its WebSocket/SSE stream. See [docs/NODE_INTEGRATION.md](docs/NODE_INTEGRATION.md) for the full mapping. The main reads:

| Endpoint | Used for |
|---|---|
| `get_status`, `get_block`, `get_blocks` | height, blocks (`get_blocks` is cost-limited per IP, so recent blocks are fetched one by one when a range would be expensive) |
| `get_address_info` | balance, nonce, validator info |
| `get_latest_transactions`, `get_address_history`, `get_indexed_transaction` | the transaction index: latest, per address (cursor paging, kind filters), and one transaction with the accounts it touched |
| `get_exchange_receipt` | an exchange transaction's result and fills |
| `get_token`, `get_tokens`, `get_token_balance` | token detection, the token list, holdings |
| `get_markets`, `get_candles`, `get_trades` | market tables, price charts, recent trades |
| `get_pools`, `get_lp_positions`, `get_spot_orders`, `get_perp_account` | pools and an account's trading state |
| `get_validators`, `staking_*` | the validator set, weights, delegation pools, staking parameters |
| `chain_spec` | slot and epoch length, every network parameter, forks |
| `governance_*`, `bridge_*` | proposals, committee, fork approvals; bridged assets, deposits, withdrawals, limits |

At 250 ms slots, block times come from slots (genesis + slot × slot length), live lists from the stream, and headers are read only for the rows on screen, paced under the node's per-IP limit. See [docs/NODE_INTEGRATION.md](docs/NODE_INTEGRATION.md#250-ms-slots).

```text
app/                       one folder per page; address/, block/ and tx/ are one prerendered page each
components/
  motion/                  page header, stats, buttons, tabs, segments, sliders, popovers, rising text
  reactbits/               RubberSegment, SquishSwitch, StatusMark (React Bits; see its README)
  chrome/                  Logo, SearchDialog, StatusBar, Keys (keyboard and whole-row clicks)
  explorer/                ChainProvider, hooks, ChainTape, Peek, Story, Settling, HistoryTable, shared UI
  tx/                      TxPage, Flow (what moved), Details
  address/  nft/  contract/  profile/
  markets/  staking/  consensus/  governance/  bridge/  node/
  charts/                  PriceChart (lightweight-charts), Bars, Sparkline, Trend
  wallet/                  ConnectButton and the link dialog
lib/
  nav.ts                   the pages, read by the header, menu, footer, search and keyboard
  story.ts  flow.ts  ops.ts   a transaction as a sentence, as movements, and its kind
  kept.ts                  stars, private names and what was opened lately (localStorage, per network)
lib/qrdx/
  client.ts                networks, transport, rate limits
  api.ts                   blocks, transactions, addresses, node health and metrics
  indexed.ts               transaction index, tokens, markets, USD prices, trade links
  stream.ts                WebSocket / SSE / polling feed
  live.ts                  announced blocks and the headers views read, paced
  consensus.ts             chain spec, slot clock, staking, governance, bridge
lib/connect/               QRDX Connect (identical to qrdx-trade's lib/connect)
lib/wallet/                the wallet link: extension discovery, phone provider, context
lib/profiles/              claim format (identical to qrdx-trade relay/src/profile-claim.ts), client
```

### Style

The tokens and motion are qrdx.org's (`app/globals.css`): Geist and Geist Mono, Instrument Serif italic for a word or two of a headline, hairline borders, colour only for meaning. Everything that moves shows something that happened, and stops under reduced motion. Words are plain: say what a thing is or does, not what the node calls it, and keep the node's own name within reach.

## License

ISC. See LICENSE.
