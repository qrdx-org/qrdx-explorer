'use client'

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, Loader2, Pause, Radio } from 'lucide-react'
import { LineTabs, Nothing, PillButton, Switch } from '@/components/motion'
import { downloadText, toCsv } from '@/lib/csv'
import { FAMILIES, familyOf, opLabel, type Family } from '@/lib/ops'
import { assetSymbol, isOracleVote, type IndexedPage, type IndexedTx } from '@/lib/qrdx/indexed'
import { sameAccount } from '@/lib/qrdx/account-id'
import { cn } from '@/lib/utils'
import { AddressLink, BlockLink, ErrorState, INK, RowsLoading, TimeAgo, TxLink } from './common'
import { useRecentIndex, useTokenMap } from './data'
import { Story } from './Story'
import { TxGlyph } from './TxGlyph'
import { TD, TH } from './ui'

type Filter = 'all' | Exclude<Family, 'vote'>
const ORDER: Exclude<Family, 'vote'>[] = ['trade', 'move', 'pool', 'create', 'stake', 'account', 'evm']
const EXPORT_PAGES = 20
/** With a filter on, pages are read until this many rows match, or this many pages are read. */
const ENOUGH = 25
const SEEK_PAGES = 5

const newer = (a: IndexedTx, b: IndexedTx) => a.block_height > b.block_height || (a.block_height === b.block_height && a.position > b.position)

/**
 * Transactions from the node's index, newest first, each told in words. Filter by what they are,
 * show only what failed, include the validators' price votes. `live` lets new ones in at the top as
 * they happen, and holds still while the pointer is on the list.
 */
export function HistoryTable({
  load,
  address,
  pageSize = 50,
  defaultShowVotes = false,
  live: follow = false,
  pick,
  start,
  empty,
}: {
  load: (q: { limit: number; cursor: string | null; kinds: string | null }) => Promise<IndexedPage>
  /** The address whose history this is: rows show their direction, and it can be exported. */
  address?: string
  pageSize?: number
  defaultShowVotes?: boolean
  live?: boolean
  /** Only operations of this name (chosen in a chart beside the list). */
  pick?: { op: string; clear: () => void } | null
  /** Begin further back than now: at this place in the index, which `label` names. */
  start?: { cursor: string; label: string; clear: () => void } | null
  empty?: React.ReactNode
}) {
  const live = follow && !start
  const tokens = useTokenMap()
  const [filter, setFilter] = useState<Filter>('all')
  const [failedOnly, setFailedOnly] = useState(false)
  const [votes, setVotes] = useState(defaultShowVotes)
  const [rows, setRows] = useState<IndexedTx[] | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The index can answer "contracts only" itself; the other families are told apart here.
  const kinds = filter === 'evm' ? 'evm' : null
  const picky = filter !== 'all' || failedOnly || !!pick
  const matches = useCallback(
    (t: IndexedTx) => (votes || !isOracleVote(t)) && (filter === 'all' || familyOf(t) === filter) && (!failedOnly || t.status === 'failed') && (!pick || opLabel(t) === pick.op),
    [votes, filter, failedOnly, pick]
  )

  // Read by the page reader, which must not start again because "Price votes" was switched.
  const test = useRef(matches)
  test.current = matches
  const want = `${filter}|${failedOnly}|${pick?.op ?? ''}`
  const turn = useRef(0)
  const fetchPage = useCallback(
    async (from: string | null) => {
      const mine = ++turn.current
      setBusy(true)
      setError(null)
      try {
        let at = from
        let found = 0
        for (let i = 0; i < (picky ? SEEK_PAGES : 1); i++) {
          const page: IndexedPage = await load({ limit: picky ? 500 : pageSize, cursor: at, kinds })
          if (mine !== turn.current) return
          const first = i === 0 && from === (start?.cursor ?? null)
          setRows((prev) => (first ? page.transactions : [...(prev ?? []), ...page.transactions]))
          at = page.next_cursor
          setCursor(at)
          found += page.transactions.filter(test.current).length
          if (!at || found >= ENOUGH) break
        }
      } catch (e) {
        if (mine !== turn.current) return
        setError(e instanceof Error ? e.message : 'Could not load transactions')
        setRows((prev) => prev ?? [])
      } finally {
        if (mine === turn.current) setBusy(false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [load, pageSize, kinds, picky, want, start?.cursor]
  )

  useEffect(() => {
    setRows(null)
    void fetchPage(start?.cursor ?? null)
  }, [fetchPage, start?.cursor])

  // New ones, from the page-wide feed. Held while the pointer rests on the list, so nothing moves under it.
  const recent = useRecentIndex()
  const [held, setHeld] = useState<IndexedTx[] | null>(null)
  const fresh = useMemo(() => (live && rows?.length && recent ? mineOf(recent.txs, address).filter((t) => newer(t, rows[0]) && (!kinds || t.kind === kinds)) : []), [live, rows, recent, kinds, address])
  const waiting = held ? fresh.filter(matches).length - held.filter(matches).length : 0
  const all = useMemo(() => [...(held ?? fresh), ...(rows ?? [])], [held, fresh, rows])

  // The whole history as CSV, with the current filters: pages of 500, paced for the node's limit
  // (8 history reads a second), up to EXPORT_PAGES of them.
  const [exporting, setExporting] = useState<{ busy: boolean; text: string } | null>(null)
  const exportCsv = async () => {
    if (!address) return
    const got: IndexedTx[] = []
    let from: string | null = null
    let more = false
    try {
      for (let i = 0; i < EXPORT_PAGES; i++) {
        setExporting({ busy: true, text: got.length ? `${got.length.toLocaleString('en-US')} rows` : 'Reading' })
        await new Promise((r) => setTimeout(r, 150))
        const page = await load({ limit: 500, cursor: from, kinds })
        got.push(...page.transactions)
        from = page.next_cursor
        more = !!from && page.transactions.length === 500
        if (!more) break
      }
      const out = got.filter(matches)
      downloadText(
        `qrdx-${address.slice(0, 12)}-${filter}-${new Date().toISOString().slice(0, 10)}.csv`,
        toCsv(out, [
          { header: 'time_utc', value: (t) => (t.timestamp ? new Date(t.timestamp * 1000).toISOString() : '') },
          { header: 'block', value: (t) => t.block_height },
          { header: 'tx_hash', value: (t) => t.tx_hash },
          { header: 'kind', value: (t) => t.kind },
          { header: 'type', value: (t) => opLabel(t) },
          { header: 'role', value: (t) => (t.roles ?? []).join(' ') },
          { header: 'status', value: (t) => t.status },
          { header: 'from', value: (t) => t.sender },
          { header: 'to', value: (t) => t.target },
          { header: 'asset', value: (t) => (t.asset ? assetSymbol(t.asset, tokens) : '') },
          { header: 'asset_address', value: (t) => t.asset },
          { header: 'amount', value: (t) => t.amount },
          { header: 'fee_qrdx', value: (t) => t.fee },
          { header: 'error', value: (t) => t.error },
        ])
      )
      setExporting(more ? { busy: false, text: `Exported the newest ${got.length.toLocaleString('en-US')}; older ones were left out.` } : null)
    } catch (e) {
      setExporting({ busy: false, text: e instanceof Error ? e.message : 'Export failed' })
    }
  }

  const shown = all.filter(matches)
  const hidden = votes ? 0 : all.filter(isOracleVote).length
  const last = rows?.[rows.length - 1]

  return (
    <div>
      <div className="flex min-h-12 flex-wrap items-center gap-x-4 border-b pr-4 sm:pr-5">
        <LineTabs<Filter>
          label="Kind of transaction"
          className="h-12 max-w-full px-1 sm:px-2"
          tabs={[{ id: 'all', label: 'Everything' }, ...ORDER.map((id) => ({ id: id as Filter, label: FAMILIES[id] }))]}
          value={filter}
          onChange={setFilter}
        />
        <div className="ml-auto flex items-center gap-4 py-2 pl-4 text-xs text-muted-foreground">
          <label className="flex cursor-pointer items-center gap-2">
            Failed only
            <Switch small checked={failedOnly} onChange={setFailedOnly} label="Show failed transactions only" />
          </label>
          <label className="flex cursor-pointer items-center gap-2" title="Validators report prices to the chain several times a minute">
            Price votes
            <Switch small checked={votes} onChange={setVotes} label="Show validators' price votes" />
          </label>
          {address && (
            <button type="button" onClick={() => void exportCsv()} disabled={exporting?.busy} title="Download this account's transactions as a spreadsheet, with the filters above" className="press flex h-7 items-center gap-1.5 rounded-full border border-foreground/15 px-3 text-foreground hover:border-foreground/40 disabled:opacity-60">
              {exporting?.busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
              {exporting?.busy ? exporting.text : 'CSV'}
            </button>
          )}
          {live && (
            <span className="hidden items-center gap-1.5 text-foreground sm:flex">
              {held ? <Pause className="h-3 w-3" /> : <Radio className="h-3 w-3 text-bid" />}
              {held ? (waiting > 0 ? `${waiting} waiting` : 'Held') : 'Live'}
            </span>
          )}
        </div>
      </div>
      {(pick || start || (exporting && !exporting.busy)) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-xs text-muted-foreground sm:px-5">
          {pick && (
            <>
              Only <span className="font-medium text-foreground">{pick.op}</span>
              <button type="button" onClick={pick.clear} className={INK}>
                Show everything
              </button>
            </>
          )}
          {start && (
            <>
              From <span className="num font-medium text-foreground">{start.label}</span> back
              <button type="button" onClick={start.clear} className={INK}>
                Back to now
              </button>
            </>
          )}
          {exporting && !exporting.busy && <span className="ml-auto">{exporting.text}</span>}
        </div>
      )}

      <div className="overflow-x-auto" onPointerEnter={(e) => live && e.pointerType === 'mouse' && setHeld(fresh)} onPointerLeave={() => setHeld(null)}>
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b text-left">
              <th className={TH}>Transaction</th>
              <th className={cn(TH, 'hidden md:table-cell')}>What happened</th>
              <th className={cn(TH, 'hidden lg:table-cell')}>By</th>
              <th className={cn(TH, 'hidden text-right sm:table-cell')}>Block</th>
              <th className={cn(TH, 'text-right')}>When</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((t, i) => {
              const into = !!address && !t.roles?.includes('sender') && !!t.roles?.some((r) => ['to', 'token_to', 'maker'].includes(r))
              const day = address ? dayOf(t.timestamp) : null
              const isFresh = live && !held && fresh.length > 0 && newer(t, rows![0])
              return (
                <Fragment key={`${t.tx_hash}:${t.position}`}>
                  {day && day !== (i ? dayOf(shown[i - 1].timestamp) : null) && (
                    <tr>
                      <td colSpan={5} className="bg-foreground/[0.02] px-4 pb-1.5 pt-3 font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground sm:px-5">
                        {day}
                      </td>
                    </tr>
                  )}
                  <tr data-row={`/tx/${t.tx_hash}`} className={cn('border-b border-foreground/[0.07] transition-colors last:border-b-0', isFresh && 'flash-in')}>
                    <td className={cn(TD, 'max-w-0 md:w-[210px] md:max-w-none')}>
                      <span className="flex items-start gap-3 md:items-center">
                        <TxGlyph tx={t} into={into} className="mt-0.5 md:mt-0" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-2 font-medium leading-tight">
                            {into && familyOf(t) === 'move' ? 'Received' : opLabel(t)}
                            {t.status === 'failed' && <span className="text-[11px] text-ask">Failed</span>}
                          </span>
                          <TxLink hash={t.tx_hash} className="hidden text-[11px] text-muted-foreground md:block" />
                          {/* On a phone the words sit under the name. */}
                          <Story tx={t} who={into} className="mt-0.5 block text-xs leading-relaxed text-muted-foreground md:hidden" />
                        </span>
                      </span>
                    </td>
                    <td className={cn(TD, 'hidden text-muted-foreground md:table-cell')}>
                      <Story tx={t} who={into} className="line-clamp-2 leading-relaxed" />
                    </td>
                    <td className={cn(TD, 'hidden max-w-[190px] lg:table-cell')}>{address && t.sender && t.roles?.includes('sender') ? <span className="text-muted-foreground">This account</span> : <AddressLink address={t.sender} avatar />}</td>
                    <td className={cn(TD, 'hidden text-right sm:table-cell')}>
                      <BlockLink height={t.block_height} />
                    </td>
                    <td className={cn(TD, 'whitespace-nowrap text-right align-top text-muted-foreground md:align-middle')}>
                      <TimeAgo timestamp={t.timestamp} />
                    </td>
                  </tr>
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      {rows === null && <RowsLoading rows={8} />}
      {rows && !shown.length && !busy && !error && (
        <Nothing title={picky ? 'Nothing like that here' : hidden ? 'Only price votes here' : 'No transactions yet'}>
          {picky && last ? `None among the ${rows.length.toLocaleString('en-US')} read so far, back to block #${last.block_height.toLocaleString('en-US')}.` : hidden ? 'Turn on “Price votes” to see what the validators reported.' : (empty ?? 'Once something happens, it shows here within a second.')}
        </Nothing>
      )}
      {error && (
        <div className="p-4">
          <ErrorState title="The transactions could not be read" error={error} onRetry={() => void fetchPage(cursor && rows?.length ? cursor : (start?.cursor ?? null))} />
        </div>
      )}
      {rows && !error && (cursor || busy) && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t p-4 text-xs text-muted-foreground">
          <PillButton variant="outline" onClick={() => void fetchPage(cursor)} disabled={busy} className="h-9 text-[13px]">
            {busy ? 'Reading…' : picky ? 'Look further back' : 'Show more'}
          </PillButton>
          {last && (
            <span className="num">
              back to <BlockLink height={last.block_height} />
              {hidden > 0 && ` · ${hidden.toLocaleString('en-US')} price votes hidden`}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

/** The feed's transactions that an account signed or received, with its part in each. */
export function mineOf(txs: IndexedTx[], address?: string): IndexedTx[] {
  if (!address) return txs
  return txs.flatMap((t) => {
    const roles = [...(sameAccount(t.sender, address) ? ['sender'] : []), ...(sameAccount(t.target, address) ? ['to'] : [])]
    return roles.length ? [{ ...t, roles }] : []
  })
}

function dayOf(timestamp: number): string {
  const d = new Date(timestamp * 1000)
  const today = new Date()
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000)
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
}
