import { keccak_256 } from '@noble/hashes/sha3.js'
import { bytesToHex, hexToBytes } from './encoding'

const DOMAIN = 'QRDX-ACCOUNT-ID-v1:'
const text = (s: string) => new TextEncoder().encode(s)
const cache = new Map<string, string>()

function derive(tag: string, body: Uint8Array): string {
  const head = text(`${DOMAIN}${tag}:`)
  const buf = new Uint8Array(head.length + body.length)
  buf.set(head)
  buf.set(body, head.length)
  return `0x${bytesToHex(keccak_256(buf).slice(-20))}`
}

/**
 * The 20-byte account an address names (qrdx-node qrdx/crypto/account_id.py to_account_id). A 0xPQ
 * address, a multisig and a protocol holder each have one, derived from the address itself: the
 * node's index files history under it, and contracts know the account by it. A 0x address is its own.
 */
export function accountId(address: string): string {
  const known = cache.get(address)
  if (known) return known
  const a = address.trim()
  const special = /^0x(SUBA|UVLT|HLPV|PROT|POOL|CLOB|PERP|VETO|BRDG|QNSA|FEES)([0-9a-f]{36})$/i.exec(a)
  const id = /^0xPQMS[0-9a-f]{38}$/i.test(a)
    ? derive('ms', hexToBytes(a.slice(6).toLowerCase()))
    : /^0xPQ[0-9a-f]{64}$/i.test(a)
      ? derive('pq', hexToBytes(a.slice(4).toLowerCase()))
      : special
        ? derive(`internal:${special[1].toUpperCase()}`, text(special[2].toLowerCase()))
        : a.toLowerCase()
  if (cache.size > 4000) cache.clear()
  cache.set(address, id)
  return id
}

export const sameAccount = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && accountId(a) === accountId(b)
