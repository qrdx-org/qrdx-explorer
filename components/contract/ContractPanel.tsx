'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, BadgeCheck, Loader2, Play } from 'lucide-react'
import { AddressLink, BlockLink, CopyButton, INK, TxLink } from '@/components/explorer/common'
import { Panel, Pill, Row, fmtNum } from '@/components/explorer/ui'
import { Disclosure, Nothing, Shimmer } from '@/components/motion'
import { getContractInfo, getContractLogs, readCall, type ContractInfo, type DecodedLog } from '@/lib/qrdx/contracts'
import { getAddressHistory, type IndexedTx } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'

/**
 * An EVM contract without its source: what it is (code, standards, a known contract by its code
 * hash), who created it and when, its recent events, and read-only calls by signature.
 */
export function ContractPanel({ address }: { address: string }) {
  const [info, setInfo] = useState<ContractInfo | null | undefined>(undefined)
  const [creation, setCreation] = useState<IndexedTx | null>(null)
  const [logs, setLogs] = useState<DecodedLog[] | null>(null)
  const [logError, setLogError] = useState<string | null>(null)
  const [only, setOnly] = useState<string | null>(null)
  const [limit, setLimit] = useState(20)

  useEffect(() => {
    let live = true
    getContractInfo(address).then((i) => live && setInfo(i))
    // The creation is the EVM row that names this address as created (tx_index.py).
    getAddressHistory(address, { limit: 500, kinds: 'evm' })
      .then(async (p) => {
        let rows = p.transactions
        let cursor = p.next_cursor
        for (let i = 0; i < 4 && cursor && !rows.some((t) => t.roles?.includes('created')); i++) {
          const next = await getAddressHistory(address, { limit: 500, kinds: 'evm', cursor })
          rows = [...rows, ...next.transactions]
          cursor = next.next_cursor
        }
        if (live) setCreation(rows.find((t) => t.roles?.includes('created')) ?? null)
      })
      .catch(() => undefined)
    getContractLogs(address)
      .then((l) => live && setLogs(l))
      .catch((e) => live && (setLogs([]), setLogError(e instanceof Error ? e.message : String(e))))
    return () => {
      live = false
    }
  }, [address])

  const names = useMemo(() => {
    const m = new Map<string, number>()
    for (const l of logs ?? []) m.set(l.name ?? 'Others', (m.get(l.name ?? 'Others') ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [logs])
  const shown = (logs ?? []).filter((l) => !only || (l.name ?? 'Others') === only)

  if (info === undefined) return <Shimmer className="h-72 w-full rounded-xl" />
  if (info === null)
    return (
      <Panel>
        <Nothing title="No contract here">This address has no code.</Nothing>
      </Panel>
    )

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Panel title="What it is">
          {info.known && (
            <div className="flex items-start gap-3 border-b px-4 py-4 text-[13px] sm:px-5">
              <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="leading-relaxed">
                <p className="font-medium">{info.known.name}</p>
                <p className="mt-0.5 text-muted-foreground">{info.known.description} Its code matches the published build exactly.</p>
                <a href={info.known.source} target="_blank" rel="noreferrer noopener" className={cn(INK, 'mt-1.5 inline-flex items-center gap-1')}>
                  Read its source <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}
          <Row k="Works like">
            {info.interfaces.length ? (
              <span className="inline-flex flex-wrap justify-end gap-1">
                {info.interfaces.map((i) => (
                  <Pill key={i}>{i}</Pill>
                ))}
              </span>
            ) : (
              'No standard it answers to'
            )}
          </Row>
          {info.erc20 && (
            <>
              <Row k="Token">{`${info.erc20.name ?? '—'} (${info.erc20.symbol ?? '—'})`}</Row>
              <Row k="Supply">{info.erc20.decimals != null && info.erc20.totalSupply ? `${fmtNum(Number(info.erc20.totalSupply) / 10 ** info.erc20.decimals, 4)} ${info.erc20.symbol ?? ''}` : '—'}</Row>
            </>
          )}
          <Row k="Made by">{creation ? <AddressLink address={creation.sender} /> : 'Not on record'}</Row>
          {creation && (
            <Row k="Made in">
              <TxLink hash={creation.tx_hash} /> <span className="text-muted-foreground">in</span> <BlockLink height={creation.block_height} />
            </Row>
          )}
          <Row k="Size">{`${info.size.toLocaleString('en-US')} bytes`}</Row>
          <Row k="Code hash" hint="A fingerprint of its code: two contracts with the same one behave the same.">
            <span className="inline-flex items-center gap-1 font-mono text-xs">
              {info.codeHash.slice(0, 12)}…{info.codeHash.slice(-6)} <CopyButton value={info.codeHash} />
            </span>
          </Row>
          {!info.known && <Row k="Source">Not known to the explorer</Row>}
        </Panel>
        <ReadContract address={address} info={info} />
        <Disclosure card title="Its code" summary={`${info.size.toLocaleString('en-US')} bytes`}>
          <div className="relative">
            <CopyButton value={info.code} label="Copy the code" className="absolute right-3 top-3 bg-card" />
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all p-4 pr-12 font-mono text-[11px] leading-relaxed text-muted-foreground">{info.code}</pre>
          </div>
        </Disclosure>
      </div>

      <Panel title="Events" right="the last 200,000 blocks">
        {!logs ? (
          <div className="space-y-4 p-5">
            {[96, 88, 92, 80].map((w) => (
              <Shimmer key={w} className="h-7" style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : !logs.length ? (
          <Nothing title={logError ? 'They could not be read' : 'None'}>{logError ?? 'It has not announced anything lately.'}</Nothing>
        ) : (
          <>
            {names.length > 1 && (
              <div className="flex flex-wrap gap-1.5 border-b px-4 py-3 sm:px-5">
                {names.map(([k, n]) => (
                  <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(only === k ? null : k)} className={cn('press num rounded-full border px-2.5 py-0.5 text-xs', only === k ? 'border-foreground bg-foreground text-background' : 'border-foreground/15 hover:border-foreground/40')}>
                    {k} <span className="opacity-60">{n}</span>
                  </button>
                ))}
              </div>
            )}
            {shown.slice(0, limit).map((l) => (
              <div key={`${l.tx}:${l.index}`} data-row={`/tx/${l.tx}`} className="border-b border-foreground/[0.07] px-4 py-3 text-[13px] transition-colors last:border-b-0 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{l.name ?? <span className="font-mono text-xs text-muted-foreground">{l.raw.topics[0]?.slice(0, 18)}…</span>}</span>
                  <span className="text-xs text-muted-foreground">
                    <BlockLink height={l.block} />
                  </span>
                </div>
                {l.args.length > 0 ? (
                  <dl className="mt-1.5 grid gap-x-5 gap-y-1 text-xs sm:grid-cols-2">
                    {l.args.map((a) => (
                      <div key={a.name} className="flex min-w-0 justify-between gap-2 sm:justify-start">
                        <dt className="shrink-0 text-muted-foreground">{a.name}</dt>
                        <dd className="min-w-0 truncate">{a.kind === 'address' ? <AddressLink address={a.value} /> : <span className="num">{a.value}</span>}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="mt-1.5 break-all font-mono text-[11px] text-muted-foreground">
                    {l.raw.topics.slice(1).join(' ')} {l.raw.data !== '0x' ? l.raw.data : ''}
                  </p>
                )}
              </div>
            ))}
            {shown.length > limit && (
              <button type="button" onClick={() => setLimit((n) => n + 40)} className="w-full border-t py-3 text-[13px] text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground">
                Show more ({(shown.length - limit).toLocaleString('en-US')} left)
              </button>
            )}
          </>
        )}
      </Panel>
    </div>
  )
}

const READS: Record<string, string[]> = {
  'ERC-20': ['balanceOf(address)', 'allowance(address,address)', 'totalSupply()'],
  'ERC-721': ['ownerOf(uint256)', 'balanceOf(address)', 'tokenURI(uint256)'],
  'ERC-1155': ['balanceOf(address,uint256)', 'uri(uint256)'],
}

/** Ask a contract a question by its function's signature. Nothing is signed or paid. */
function ReadContract({ address, info }: { address: string; info: ContractInfo }) {
  const offers = useMemo(() => [...new Set([...info.interfaces.flatMap((i) => READS[i] ?? []), 'owner()'])].slice(0, 6), [info])
  const [signature, setSignature] = useState(offers[0])
  const [args, setArgs] = useState<string[]>([])
  const [out, setOut] = useState<{ words: string[]; data: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const types = (/\(([^)]*)\)/.exec(signature)?.[1] ?? '').split(',').map((t) => t.trim()).filter(Boolean)
  const ask = async () => {
    setBusy(true)
    setError(null)
    setOut(null)
    try {
      setOut(await readCall(address, signature, types.map((_, i) => args[i] ?? '')))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title="Ask it something" right="Free, nothing to sign">
      <form
        className="space-y-3 p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault()
          void ask()
        }}
      >
        <div className="flex flex-wrap gap-1.5">
          {offers.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setSignature(s)
                setArgs([])
                setOut(null)
                setError(null)
              }}
              className={cn('press rounded-full border px-2.5 py-0.5 font-mono text-[11px]', s === signature ? 'border-foreground bg-foreground text-background' : 'border-foreground/15 hover:border-foreground/40')}
            >
              {s.slice(0, s.indexOf('('))}
            </button>
          ))}
        </div>
        <input value={signature} onChange={(e) => setSignature(e.target.value)} spellCheck={false} aria-label="The function to call" className="field h-10 w-full px-3 font-mono text-[13px]" />
        {types.map((t, i) => (
          <label key={`${signature}:${i}`} className="block text-xs text-muted-foreground">
            {t}
            <input
              value={args[i] ?? ''}
              onChange={(e) => setArgs((a) => types.map((_, j) => (j === i ? e.target.value : (a[j] ?? ''))))}
              spellCheck={false}
              placeholder={t === 'address' ? '0x…' : t.startsWith('uint') ? '1' : ''}
              className="field mt-1 h-10 w-full px-3 font-mono text-[13px] text-foreground"
            />
          </label>
        ))}
        <button type="submit" disabled={busy} className="press inline-flex h-9 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground disabled:opacity-50">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Ask
        </button>
        {error && <p className="break-words text-[13px] text-ask">{error}</p>}
        {out && (
          <div className="rise-in divide-y rounded-lg border text-xs">
            {out.words.length ? (
              out.words.slice(0, 16).map((w, i) => <Word key={i} word={w} />)
            ) : (
              <p className="p-3 text-muted-foreground">It answered with nothing.</p>
            )}
          </div>
        )}
      </form>
    </Panel>
  )
}

/** One word of an answer, read as what it most likely is, with the raw word under it. */
function Word({ word }: { word: string }) {
  const n = BigInt(word)
  const address = n > 0xffffffffffffffffffffffffn && n <= (1n << 160n) - 1n ? `0x${word.slice(-40)}` : null
  return (
    <div className="p-3">
      <p className="num text-[13px] font-medium">{address ? <AddressLink address={address} /> : n < 1n << 128n ? n.toLocaleString('en-US') : 'A long value'}</p>
      <p className="mt-1 break-all font-mono text-[10.5px] text-muted-foreground">{word}</p>
    </div>
  )
}
