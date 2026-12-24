'use client'

import { useEffect, useRef, useState } from 'react'
import { CornerDownLeft, Loader2 } from 'lucide-react'
import { useChain } from '@/components/explorer/ChainProvider'
import { CopyButton } from '@/components/explorer/common'
import { Panel } from '@/components/explorer/ui'
import { Nothing, Segment } from '@/components/motion'
import { nodeRequestRaw, rpcCall } from '@/lib/qrdx/client'
import { cn } from '@/lib/utils'
import { JsonView } from './JsonView'

type Kind = 'rest' | 'rpc'
const READY: Record<Kind, { ask: string; words: string }[]> = {
  rest: [
    { ask: 'get_status', words: 'The newest block' },
    { ask: 'get_block?block=100', words: 'A block' },
    { ask: 'get_latest_transactions?limit=5', words: 'New transactions' },
    { ask: 'get_markets?kind=spot', words: 'Markets' },
    { ask: 'get_pools', words: 'Pools' },
    { ask: 'chain_spec', words: 'The rules' },
    { ask: 'healthz', words: 'Its health' },
  ],
  rpc: [
    { ask: 'eth_blockNumber []', words: 'The newest block' },
    { ask: 'staking_getValidators []', words: 'Validators' },
    { ask: 'exchange_getTokens []', words: 'Tokens' },
    { ask: 'perp_getMarkets []', words: 'Perpetuals' },
    { ask: 'exchange_getNftCollections []', words: 'NFT collections' },
    { ask: 'governance_getStatus []', words: 'Governance' },
    { ask: 'eth_gasPrice []', words: 'Gas price' },
  ],
}

interface Answer {
  ask: string
  kind: Kind
  ms: number
  bytes: number
  value: unknown
  error: string | null
}

/** Ask the node anything it answers to anyone, and read what it says. */
export function Console() {
  const { network } = useChain()
  const [kind, setKind] = useState<Kind>('rest')
  const [text, setText] = useState(READY.rest[0].ask)
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const turn = useRef(0)

  // "method [params]"; a bare method asks with none.
  const split = (s: string) => {
    const i = s.trim().search(/\s|\[/)
    return i < 0 ? { method: s.trim(), params: '[]' } : { method: s.trim().slice(0, i), params: s.trim().slice(i).trim() || '[]' }
  }
  const curl = (k: Kind, s: string) => {
    if (k === 'rest') return `curl '${network.nodeApiUrl}/${s.trim().replace(/^\//, '').replace(/'/g, '%27')}'`
    const { method, params } = split(s)
    return `curl ${network.rpcUrl} -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"${method}","params":${params.replace(/'/g, "'\\''")}}'`
  }

  const ask = async (k: Kind, s: string) => {
    if (!s.trim()) return
    const mine = ++turn.current
    setBusy(true)
    const start = performance.now()
    let value: unknown = null
    let error: string | null = null
    try {
      if (k === 'rest') {
        const r = await nodeRequestRaw<unknown>(s.trim().replace(/^\//, ''))
        value = r.data
        if (r.status >= 400) error = `It answered with an error (${r.status}).`
      } else {
        const { method, params } = split(s)
        const list = JSON.parse(params) as unknown
        if (!Array.isArray(list)) throw new Error('What follows the method must be a list, such as ["0x…", "latest"].')
        value = await rpcCall<unknown>(method, list)
      }
    } catch (e) {
      error = e instanceof SyntaxError ? 'That list could not be read. Write it as JSON, such as ["0x…", "latest"].' : e instanceof Error ? e.message : String(e)
    }
    if (mine !== turn.current) return
    setBusy(false)
    setAnswer({ ask: s.trim(), kind: k, ms: performance.now() - start, bytes: value == null ? 0 : JSON.stringify(value).length, value, error })
  }

  // Opens with an answer already there, to show what one looks like.
  useEffect(() => {
    void ask('rest', READY.rest[0].ask)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Panel
      title="Ask it yourself"
      right={
        <Segment<Kind>
          label="Which interface"
          size="xs"
          quiet
          value={kind}
          onChange={(k) => {
            setKind(k)
            setText(READY[k][0].ask)
          }}
          options={[
            { value: 'rest', label: 'REST' },
            { value: 'rpc', label: 'JSON-RPC' },
          ]}
        />
      }
    >
      <form
        className="border-b p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault()
          void ask(kind, text)
        }}
      >
        <div className="flex gap-2">
          <label className="field flex h-11 min-w-0 flex-1 items-center rounded-xl px-4 font-mono text-[13px]">
            {kind === 'rest' && <span className="hidden shrink-0 text-muted-foreground sm:inline">{network.nodeApiUrl.replace(/^https?:\/\//, '')}/</span>}
            <input value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label={kind === 'rest' ? 'Path' : 'Method and its list of parameters'} className="min-w-0 flex-1 bg-transparent outline-none" />
          </label>
          <button type="submit" disabled={busy || !text.trim()} className="press inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CornerDownLeft className="h-4 w-4" />} Ask
          </button>
        </div>
        <div className="no-bar -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1">
          {READY[kind].map((r) => (
            <button
              key={r.ask}
              type="button"
              onClick={() => {
                setText(r.ask)
                void ask(kind, r.ask)
              }}
              className={cn('press h-7 shrink-0 rounded-full border px-3 text-xs', text === r.ask ? 'border-foreground/45' : 'border-foreground/12 text-muted-foreground hover:border-foreground/40 hover:text-foreground')}
            >
              {r.words}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Or type any path or method the node knows. It answers from what it holds now.</p>
      </form>
      {!answer ? (
        <Nothing title="Asking…" />
      ) : (
        <div className={cn('transition-opacity duration-200', busy && 'opacity-50')} aria-live="polite">
          <div className="num flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
            <span className="min-w-0 truncate font-mono text-foreground">{answer.ask}</span>
            <span>{Math.round(answer.ms)} ms</span>
            {answer.bytes > 0 && <span>{answer.bytes < 1024 ? `${answer.bytes} bytes` : `${(answer.bytes / 1024).toFixed(1)} KB`}</span>}
            <span className="ml-auto flex items-center gap-1">
              as curl <CopyButton value={curl(answer.kind, answer.ask)} />
            </span>
          </div>
          {answer.error && <p className="border-b px-4 py-3 text-[13px] text-ask sm:px-5">{answer.error}</p>}
          {answer.value != null && (
            <div className="max-h-[440px] overflow-auto px-3 py-3 sm:px-4">
              <JsonView key={`${answer.ask}:${answer.ms}`} value={answer.value} />
            </div>
          )}
        </div>
      )}
    </Panel>
  )
}
