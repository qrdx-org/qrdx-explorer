'use client'

import { useState } from 'react'
import { CheckCircle2, Clock, Loader2, Search } from 'lucide-react'
import { Panel } from '@/components/explorer/ui'
import { Segment } from '@/components/motion'
import { getBridgeDeposit, type BridgeAsset, type BridgeDeposit } from '@/lib/qrdx/consensus'

/** Where a deposit has got to, by the number the lockbox gave it. */
export function FindDeposit({ assets, chainName }: { assets: BridgeAsset[]; chainName: (id: number) => string }) {
  const chains = [...new Set(assets.map((a) => a.chain))]
  const [chain, setChain] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [found, setFound] = useState<{ id: string; result: BridgeDeposit | null; error: string | null } | null>(null)
  // "42161:17" whole, or only the number when the chain is chosen here.
  const typed = text.trim()
  const from = chain ?? (chains.length ? String(chains[0]) : null)
  const id = /^\d+:\d+$/.test(typed) ? typed : from && /^\d+$/.test(typed) ? `${from}:${typed}` : null
  const busy = !!found && !found.result && !found.error

  const look = async () => {
    if (!id) return
    setFound({ id, result: null, error: null })
    const next = await getBridgeDeposit(id).then(
      (result) => ({ id, result, error: null }),
      (e) => ({ id, result: null, error: e instanceof Error ? e.message : String(e) })
    )
    setFound((f) => (f?.id === id ? next : f))
  }
  const seen = found?.result?.pending ?? []
  return (
    <Panel title="Find a deposit" bodyClassName="p-4 sm:p-5">
      {chains.length > 1 && <Segment label="From which chain" className="mb-3" value={from!} onChange={setChain} options={chains.map((c) => ({ value: String(c), label: chainName(c) }))} />}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void look()
        }}
      >
        <label className="field flex h-11 min-w-0 flex-1 items-center rounded-xl px-4">
          <input value={text} onChange={(e) => setText(e.target.value.replace(/[^\d:]/g, ''))} placeholder={chains.length ? 'Its number, such as 17' : '42161:17'} aria-label="The deposit’s number" spellCheck={false} className="num w-full bg-transparent text-[15px] outline-none placeholder:text-muted-foreground/70" />
        </label>
        <button type="submit" disabled={!id || busy} className="press inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Find
        </button>
      </form>
      <div className="mt-4 min-h-[3.5rem] text-[13px] leading-relaxed text-muted-foreground" aria-live="polite">
        {!found ? (
          <>The lockbox gave your deposit a number, in the transaction you sent there. {chains.length ? '' : 'Write it after the other chain’s ID: 42161 is Arbitrum.'}</>
        ) : found.error ? (
          <span className="text-ask">{found.error}</span>
        ) : !found.result ? (
          'Looking…'
        ) : found.result.minted ? (
          <span className="flex items-start gap-2.5 text-foreground">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-bid" /> It arrived. The amount was made on QRDX.
          </span>
        ) : seen.length ? (
          <span className="flex items-start gap-2.5">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            <span>
              <span className="text-foreground">On its way.</span>{' '}
              {seen.map((p, i) => {
                const n = Array.isArray(p.voters) ? p.voters.length : Object.keys(p.voters).length
                return (
                  <span key={i}>
                    {n} validator{n === 1 ? ' has' : 's have'} seen it, since block {p.since.toLocaleString('en-US')}.{' '}
                  </span>
                )
              })}
              {seen.length > 1 && 'They do not agree on what was sent yet.'}
            </span>
          </span>
        ) : (
          'Not here yet, and no validator has seen it. They only read blocks that are final on the other chain, so a new deposit takes a while to show.'
        )}
      </div>
    </Panel>
  )
}
