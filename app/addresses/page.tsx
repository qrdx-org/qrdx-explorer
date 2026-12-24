'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { ActiveAccounts, KnownAccounts, LargestAccounts, ProtocolAccounts } from '@/components/address/AccountLists'
import { reachOf, useActivity } from '@/components/explorer/activity'
import { useAsync } from '@/components/explorer/hooks'
import { KeptShelf } from '@/components/explorer/KeptShelf'
import { useTab } from '@/components/explorer/useTab'
import { Panel, Tabs } from '@/components/explorer/ui'
import { PageHeader, Stats, WRAP } from '@/components/motion'
import { useKept } from '@/lib/kept'
import { getTopAddresses } from '@/lib/qrdx'
import { accountId } from '@/lib/qrdx/account-id'
import { getProtocolAddresses } from '@/lib/qrdx/accounts'
import { isOracleVote } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'

const TABS = ['active', 'known', 'protocol', 'largest'] as const
type Tab = (typeof TABS)[number]

/** Accounts worth a look: the busy ones, the chain's own wallets, and what the protocol holds for others. */
export default function AccountsPage() {
  const [tab, setTab] = useTab<Tab>(TABS)
  const [text, setText] = useState('')
  const { txs, since } = useActivity()
  const kept = useKept()
  const rich = useAsync(() => getTopAddresses(100).catch(() => []), [])
  const protocol = useAsync(() => getProtocolAddresses(), [])
  const { senders, newest } = useMemo(() => {
    const people = txs.filter((t) => !isOracleVote(t) && t.sender)
    return { senders: new Set(people.map((t) => accountId(t.sender!))).size, newest: people.length }
  }, [txs])
  const q = text.trim().toLowerCase()
  const held = protocol.data ? protocol.data.pools.length + protocol.data.order_books.length + protocol.data.vaults.length + 5 + (protocol.data.staker_fees ? 1 : 0) + (protocol.data.qns_mint_authority ? 1 : 0) : null
  const starred = kept.stars.filter((s) => s.kind === 'address' || s.kind === 'token').length

  return (
    <div>
      <PageHeader eyebrow="Accounts" title={[{ text: 'Who is on' }, { text: 'the chain', serif: true }]} text="The accounts at work now, the wallets the chain began with, and those the protocol keeps for everyone. Star any of them, or give it a name only you see.">
        <Stats
          items={[
            { label: 'Active', value: txs.length ? senders.toLocaleString('en-US') : '…', sub: txs.length ? `in the last ${reachOf({ since })}` : 'reading' },
            { label: 'Sent by them', value: txs.length ? newest.toLocaleString('en-US') : '…', sub: 'transactions' },
            { label: 'Kept by the protocol', value: held != null ? held.toLocaleString('en-US') : protocol.loading ? '…' : '–', sub: 'pools, books and escrows, with no key' },
            { label: 'Yours', value: starred.toLocaleString('en-US'), sub: starred === 1 ? 'starred on this device' : 'starred on this device' },
          ]}
        />
      </PageHeader>
      <div className={cn(WRAP, 'space-y-6 py-8')}>
        <KeptShelf />
        <Panel>
          <div className="flex flex-wrap items-center border-b">
            <Tabs<Tab>
              className="max-w-full border-b-0"
              tabs={[
                { id: 'active', label: 'Active now' },
                { id: 'known', label: 'The chain’s wallets' },
                { id: 'protocol', label: 'Kept by the protocol' },
                ...(rich.data?.length ? [{ id: 'largest' as Tab, label: 'Largest' }] : []),
              ]}
              value={tab}
              onChange={setTab}
              label="Which accounts"
            />
            <label className="field mx-4 mb-3 flex h-9 w-full items-center gap-2 rounded-full px-3.5 sm:my-1.5 sm:ml-auto sm:mr-5 sm:w-60">
              <Search className="h-3.5 w-3.5 text-muted-foreground" />
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Name or address" aria-label="Filter these accounts" className="w-full bg-transparent text-[13px] outline-none placeholder:text-muted-foreground" />
            </label>
          </div>
          {tab === 'active' && <ActiveAccounts q={q} />}
          {tab === 'known' && <KnownAccounts q={q} />}
          {tab === 'protocol' && <ProtocolAccounts q={q} />}
          {tab === 'largest' && rich.data && <LargestAccounts q={q} rich={rich.data} />}
        </Panel>
      </div>
    </div>
  )
}
