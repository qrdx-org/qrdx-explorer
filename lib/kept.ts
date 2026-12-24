'use client'

import { useSyncExternalStore } from 'react'
import { getActiveNetwork } from '@/lib/qrdx'
import { sameAccount } from '@/lib/qrdx/account-id'

/**
 * What this browser keeps for its reader: starred accounts, tokens, blocks and transactions, private
 * names for addresses, and what was opened lately. Stored per network in localStorage; nothing is sent
 * anywhere.
 */
export type KeptKind = 'address' | 'token' | 'block' | 'tx'
export interface KeptItem {
  kind: KeptKind
  id: string
  /** What to call it: a token's symbol, a transaction's one line. */
  label?: string
  at: number
}
interface Kept {
  stars: KeptItem[]
  recent: KeptItem[]
  /** Private names. An account keeps its name whichever of its two addresses is shown. */
  names: { address: string; name: string }[]
}

const EMPTY: Kept = { stars: [], recent: [], names: [] }
const RECENT_MAX = 12
const listeners = new Set<() => void>()
let cache: { key: string; value: Kept } | null = null

const storageKey = () => `qrdx-explorer:kept:${getActiveNetwork().type}`

function read(): Kept {
  if (typeof window === 'undefined') return EMPTY
  const key = storageKey()
  if (cache?.key === key) return cache.value
  let value = EMPTY
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Kept> | null
    if (raw) value = { stars: raw.stars ?? [], recent: raw.recent ?? [], names: Array.isArray(raw.names) ? raw.names : [] }
  } catch {
    // Unreadable or blocked storage: start empty.
  }
  cache = { key, value }
  return value
}

function write(value: Kept) {
  const key = storageKey()
  cache = { key, value }
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Kept for this visit only.
  }
  for (const l of listeners) l()
}

const same = (a: Pick<KeptItem, 'kind' | 'id'>, b: Pick<KeptItem, 'kind' | 'id'>) => a.kind === b.kind && (a.id.toLowerCase() === b.id.toLowerCase() || (a.kind === 'address' && sameAccount(a.id, b.id)))

export function toggleStar(item: Omit<KeptItem, 'at'>) {
  const k = read()
  const on = k.stars.some((s) => same(s, item))
  write({ ...k, stars: on ? k.stars.filter((s) => !same(s, item)) : [{ ...item, at: Date.now() }, ...k.stars] })
}

/** Note that something was opened. The newest first, each once. */
export function remember(item: Omit<KeptItem, 'at'>) {
  const k = read()
  const first = k.recent[0]
  if (first && same(first, item) && first.label === item.label) return
  write({ ...k, recent: [{ ...item, at: Date.now() }, ...k.recent.filter((r) => !same(r, item))].slice(0, RECENT_MAX) })
}

export function setPrivateName(address: string, name: string) {
  const k = read()
  const clean = name.trim().slice(0, 40)
  const rest = k.names.filter((x) => !sameAccount(x.address, address))
  write({ ...k, names: clean ? [{ address, name: clean }, ...rest] : rest })
}

export const clearRecent = () => write({ ...read(), recent: [] })

function subscribe(l: () => void) {
  listeners.add(l)
  // Another tab of this site changed the list.
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith('qrdx-explorer:kept:')) {
      cache = null
      l()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', onStorage)
  }
}

export const useKept = (): Kept => useSyncExternalStore(subscribe, read, () => EMPTY)
export const useStarred = (kind: KeptKind, id: string) => useKept().stars.some((s) => same(s, { kind, id }))
export const nameIn = (k: Pick<Kept, 'names'>, address: string | null | undefined): string | undefined => (address && k.names.length ? k.names.find((x) => sameAccount(x.address, address))?.name : undefined)
/** The reader's private name for an address, if they gave it one. */
export const usePrivateName = (address: string | null | undefined): string | undefined =>
  useSyncExternalStore(
    subscribe,
    () => nameIn(read(), address),
    () => undefined
  )

export const keptHref = (i: Pick<KeptItem, 'kind' | 'id'>) => (i.kind === 'block' ? `/block/${i.id}` : i.kind === 'tx' ? `/tx/${i.id}` : `/address/${i.id}`)
