'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
import { useChain, useHead } from '@/components/explorer/ChainProvider'
import { CopyButton } from '@/components/explorer/common'
import { useAsync, usePolled } from '@/components/explorer/hooks'
import { Panel, Pill, Row, Table, TD, TH } from '@/components/explorer/ui'
import { Nothing, PageHeader, PillButton, Shimmer, Stats, WRAP } from '@/components/motion'
import { Console } from '@/components/node/Console'
import { Latency } from '@/components/node/Latency'
import { formatDuration } from '@/lib/format'
import { LINKS } from '@/lib/nav'
import { getChainStatus, getNodeHealth, getNodeMetrics, getPeers, getRpcInfo, getStateRoots, type NodeMetrics } from '@/lib/qrdx'
import { cn } from '@/lib/utils'

const TRANSPORT: Record<string, string> = { websocket: 'over a WebSocket', sse: 'as server-sent events', polling: 'by asking again and again' }
const ENDED: Record<string, { words: string; bad: boolean }> = { crashed: { words: 'In a crash', bad: true }, exception: { words: 'In an error', bad: true }, killed: { words: 'Cut off from outside', bad: true } }
const n = (x: number | null | undefined) => (x == null ? '–' : x.toLocaleString('en-US'))

/** The node this site reads from: whether it is well, how fast it answers, what it offers, and what it says when asked. */
export default function NodePage() {
  const { network, stream, spec } = useChain()
  const height = useHead(1000)
  const health = usePolled(() => getNodeHealth(), 10_000)
  const status = usePolled(() => getChainStatus(), 10_000)
  const metrics = usePolled(() => getNodeMetrics(), 10_000)
  const peers = usePolled(() => getPeers(), 20_000)
  const roots = usePolled(() => getStateRoots(), 10_000)
  const rpc = useAsync(() => getRpcInfo(), [])
  const h = health.data
  const m = metrics.data
  const down = !!h && !h.online
  const calls = (m?.rpcRequests ?? []).reduce((s, r) => s + r.count, 0)
  const ended = h?.previousRun ? (ENDED[h.previousRun.how] ?? { words: 'On purpose', bad: false }) : null

  return (
    <div>
      <PageHeader
        eyebrow="Node"
        title={[{ text: 'Where all of this' }, { text: 'comes from', serif: true }]}
        text="Everything on this site is read from one node, in your browser, as you look. This is how it is doing."
        badge={h && !(h.online && h.ready) ? <Pill tone={down ? 'ask' : 'warn'}>{down ? 'No answer' : 'Catching up'}</Pill> : undefined}
        actions={
          <PillButton href={LINKS.nodeApi} variant="outline" arrow>
            Its API
          </PillButton>
        }
      >
        <Stats
          items={[
            { label: 'Newest block', value: height >= 0 ? n(height) : status.data ? n(status.data.height) : '…', sub: network.nodeApiUrl.replace(/^https?:\/\//, '') },
            { label: 'Up for', value: h ? formatDuration(h.uptimeSeconds ?? m?.uptimeSeconds) : '…', sub: h?.version ? `version ${h.version}` : undefined },
            { label: 'Calls answered', value: m ? n(calls) : metrics.error ? '–' : '…', sub: m?.rateLimited ? `${n(m.rateLimited)} refused for coming too fast` : 'since it started' },
            { label: 'Watching live', value: m?.streamSubscribers != null ? n(m.streamSubscribers) : m || metrics.error ? '–' : '…', sub: 'browsers and apps, you among them' },
          ]}
        />
      </PageHeader>
      <div className={cn(WRAP, 'space-y-6 py-8')}>
        {down && (
          <Panel bodyClassName="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
            <span className="text-sm">
              <span className="font-medium text-ask">The node does not answer.</span> <span className="text-muted-foreground">What you see may be out of date.</span>
            </span>
            <PillButton variant="outline" className="h-9 text-[13px]" onClick={() => location.reload()}>
              Try again
            </PillButton>
          </Panel>
        )}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_372px]">
          <Latency />
          <Panel title="What it offers">
            <Offer ok={status.data ? true : h ? h.online : null} name="REST API" text="Blocks, accounts and markets" />
            <Offer ok={stream.state === 'live' ? true : stream.state === 'connecting' ? null : false} name="Live stream" text={stream.state === 'live' ? `New blocks reach you ${TRANSPORT[stream.transport ?? ''] ?? ''}` : (stream.error ?? 'Connecting')} />
            <Offer ok={rpc.data ? rpc.data.available : null} name="JSON-RPC" text={rpc.data?.available ? `Contracts and wallets, chain ${rpc.data.chainId ?? '–'}` : rpc.data ? 'Turned off on this node' : 'Asking'} />
            <Offer ok={spec ? true : null} name="Chain spec" text="The rules it follows" />
            <Offer ok={m ? true : metrics.error ? false : null} name="Metrics" text={m ? 'The figures on this page' : 'Not given'} />
          </Panel>
        </div>

        <Console />

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title="The node">
            <Row k="Address">
              <span className="font-mono text-xs">{network.nodeApiUrl}</span>
            </Row>
            <Row k="Its ID" wrap>
              {status.data?.nodeId ? <Hash value={status.data.nodeId} /> : '–'}
            </Row>
            <Row k="Version">
              {h?.version ?? spec?.node_version ?? '–'}
              {spec?.build && <span className="text-muted-foreground"> (build {spec.build.version})</span>}
            </Row>
            {m?.residentBytes != null && <Row k="Memory in use">{(m.residentBytes / 1024 ** 3).toFixed(2)} GB</Row>}
            <Row k="Waiting transactions">{n(m?.mempoolPending)}</Row>
            <Row k="Branches undone" hint="Times it had to swap its newest blocks for better ones.">
              {m ? n(m.reorgs ?? 0) : '–'}
            </Row>
            <Row k="Validators caught cheating">{m ? n(m.slashingEvents ?? 0) : '–'}</Row>
            {h?.previousRun && ended && (
              <Row k="Its last run ended" hint={h.previousRun.detail || undefined}>
                <span className={ended.bad ? 'text-warn' : ''}>{ended.words}</span>
                {h.previousRun.uptimeSeconds != null && <span className="text-muted-foreground"> after {formatDuration(h.previousRun.uptimeSeconds)}</span>}
              </Row>
            )}
            {!!h?.uncleanExits && <Row k="Stopped by accident">{h.uncleanExits === 1 ? 'once' : `${n(h.uncleanExits)} times`}</Row>}
          </Panel>
          <Panel title="Its state, in five hashes" right={roots.data ? (roots.data.enforced ? 'Checked in every block' : 'Watched, not enforced') : undefined}>
            {roots.data ? (
              <>
                <Row k="All of it" hint="Two nodes with the same one agree on every balance, order and token." wrap>
                  <Hash value={roots.data.unifiedStateRoot} />
                </Row>
                <Row k="Coins" wrap>
                  <Hash value={roots.data.utxoRoot} />
                </Row>
                <Row k="Accounts" wrap>
                  <Hash value={roots.data.accountRoot} />
                </Row>
                <Row k="The exchange" wrap>
                  <Hash value={roots.data.exchangeRoot} />
                </Row>
                <Row k="Tokens" wrap>
                  <Hash value={roots.data.tokenRoot} />
                </Row>
              </>
            ) : roots.loading ? (
              <div className="space-y-5 p-5">
                {[100, 92, 96, 90].map((w) => (
                  <Shimmer key={w} className="h-4" style={{ width: `${w}%` }} />
                ))}
              </div>
            ) : (
              <Nothing title="Not given" />
            )}
          </Panel>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Traffic metrics={m} error={metrics.error} />
          <div className="space-y-6">
            {!!m?.priceSources.length && (
              <Panel title="Where it reads outside prices" right={`${m.priceSources.filter((s) => s.up).length} of ${m.priceSources.length} answer it`}>
                {m.priceSources.map((s) => (
                  <Offer key={s.source} ok={s.up} name={s.source} text={s.up ? 'Answering' : 'Not answering this node'} />
                ))}
              </Panel>
            )}
            <Panel title="Other nodes it talks to" right={peers.data?.length ? n(peers.data.length) : undefined}>
              {!peers.data ? (
                peers.error ? (
                  <Nothing title="Could not be read" />
                ) : (
                  <Shimmer className="m-5 h-5" />
                )
              ) : !peers.data.length ? (
                <Nothing title="None right now">It makes and checks its own blocks until others join it.</Nothing>
              ) : (
                <Table
                  head={
                    <>
                      <th className={TH}>Node</th>
                      <th className={cn(TH, 'hidden sm:table-cell')}>Address</th>
                      <th className={cn(TH, 'text-right')}>Standing</th>
                    </>
                  }
                >
                  {peers.data.map((p) => (
                    <tr key={p.nodeId} className="border-b border-foreground/[0.07] last:border-b-0">
                      <td className={cn(TD, 'font-mono text-xs')}>
                        {p.nodeId.slice(0, 14)}… <CopyButton value={p.nodeId} />
                      </td>
                      <td className={cn(TD, 'hidden font-mono text-xs text-muted-foreground sm:table-cell')}>{p.isPublic ? p.url || 'public' : 'not public'}</td>
                      <td className={cn(TD, 'text-right')}>{p.reputationScore ?? '–'}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>
          </div>
        </div>
      </div>
    </div>
  )
}

function Offer({ ok, name, text }: { ok: boolean | null; name: string; text: string }) {
  return (
    <div className="flex items-center gap-3.5 border-b border-foreground/[0.07] px-4 py-3 text-[13px] last:border-b-0 sm:px-5">
      <span className={cn('h-2 w-2 shrink-0 rounded-full', ok ? 'bg-bid' : ok === false ? 'bg-ask' : 'bg-foreground/25')} />
      <span className="min-w-0 flex-1">
        <span className="font-medium">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">{text}</span>
      </span>
      <span className="text-xs text-muted-foreground">{ok ? 'On' : ok === false ? 'Off' : '…'}</span>
    </div>
  )
}

const Hash = ({ value }: { value: string }) => (
  <span className="inline-flex items-start gap-1">
    <span className="break-all text-left font-mono text-xs">{value}</span>
    <CopyButton value={value} />
  </span>
)

/** What it has been asked since it started, most asked first. The bar is each one's share of the busiest. */
function Traffic({ metrics, error }: { metrics: NodeMetrics | null; error: string | null }) {
  const [text, setText] = useState('')
  const [all, setAll] = useState(false)
  const rows = metrics?.rpcRequests ?? []
  const most = rows[0]?.count ?? 1
  const q = text.trim().toLowerCase()
  const found = rows.filter((r) => !q || r.method.toLowerCase().includes(q))
  const shown = all || q ? found : found.slice(0, 12)
  return (
    <Panel
      title="What it is asked"
      right={
        rows.length > 12 ? (
          <label className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Find a method" aria-label="Find a method" className="w-28 bg-transparent text-foreground outline-none placeholder:text-muted-foreground" />
          </label>
        ) : undefined
      }
    >
      {!metrics ? (
        error ? (
          <Nothing title="Not given">{error}</Nothing>
        ) : (
          <div className="space-y-5 p-5">
            {[100, 82, 74, 60].map((w) => (
              <Shimmer key={w} className="h-4" style={{ width: `${w}%` }} />
            ))}
          </div>
        )
      ) : !rows.length ? (
        <Nothing title="Nothing yet" />
      ) : (
        <>
          <div className="max-h-[560px] overflow-y-auto py-1.5">
            {shown.map((r) => (
              <div key={r.method} className="relative flex items-center justify-between gap-4 px-4 py-2 text-[13px] sm:px-5">
                <span aria-hidden className="absolute inset-y-0.5 left-0 rounded-r-md bg-foreground/[0.07] transition-[width] duration-700 ease-out-expo" style={{ width: `${(r.count / most) * 100}%` }} />
                <span className="relative min-w-0 truncate font-mono text-xs">{r.method}</span>
                <span className="num relative shrink-0">
                  {n(r.count)}
                  {r.errors > 0 && <span className="ml-2 text-xs text-ask">{n(r.errors)} failed</span>}
                </span>
              </div>
            ))}
            {!shown.length && <Nothing title="None like that" />}
          </div>
          {!q && found.length > 12 && (
            <button type="button" onClick={() => setAll((a) => !a)} className="press w-full border-t py-3 text-center text-[13px] text-muted-foreground hover:text-foreground">
              {all ? 'Fewer' : `All ${found.length}`}
            </button>
          )}
        </>
      )}
    </Panel>
  )
}
