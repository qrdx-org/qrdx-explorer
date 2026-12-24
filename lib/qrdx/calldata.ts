/** The common contract calls and events, by their selectors, so input data can be read as words. */

const CALLS: Record<string, [string, string[]]> = {
  a9059cbb: ['transfer', ['address to', 'uint256 amount']],
  '095ea7b3': ['approve', ['address spender', 'uint256 amount']],
  '23b872dd': ['transferFrom', ['address from', 'address to', 'uint256 amount']],
  '40c10f19': ['mint', ['address to', 'uint256 amount']],
  '42966c68': ['burn', ['uint256 amount']],
  d0e30db0: ['deposit', []],
  '2e1a7d4d': ['withdraw', ['uint256 amount']],
  a22cb465: ['setApprovalForAll', ['address operator', 'bool approved']],
  '42842e0e': ['safeTransferFrom', ['address from', 'address to', 'uint256 tokenId']],
  f2fde38b: ['transferOwnership', ['address newOwner']],
  '715018a6': ['renounceOwnership', []],
}

const EVENTS: Record<string, [string, string[]]> = {
  ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef: ['Transfer', ['from', 'to', 'amount']],
  '8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925': ['Approval', ['owner', 'spender', 'amount']],
  '17307eab39ab6107e8899845ad3d59bd9653f200f220920489ca2b5937696c31': ['ApprovalForAll', ['owner', 'operator', 'approved']],
  '8be0079c531659141344cd1fd0a4f28419497f9722a3daafe3b4186f6b6457e0': ['OwnershipTransferred', ['previousOwner', 'newOwner']],
}

export interface DecodedArg {
  name: string
  type: 'address' | 'number' | 'bool'
  value: string
}

const word = (hex: string, type: string): DecodedArg['value'] => (type === 'address' ? `0x${hex.slice(24)}` : type === 'bool' ? (BigInt(`0x${hex}`) ? 'yes' : 'no') : BigInt(`0x${hex}`).toString())

/** A call's name and arguments; null when its selector is not one of the common ones or the data does not fit. */
export function readCall(input: string): { name: string; args: DecodedArg[] } | null {
  const hex = input.replace(/^0x/, '').toLowerCase()
  const known = CALLS[hex.slice(0, 8)]
  if (!known || hex.length !== 8 + known[1].length * 64) return null
  return {
    name: known[0],
    args: known[1].map((a, i) => {
      const [type, name] = a.split(' ')
      return { name, type: type === 'uint256' ? 'number' : (type as 'address' | 'bool'), value: word(hex.slice(8 + i * 64, 8 + (i + 1) * 64), type) }
    }),
  }
}

export function readEvent(topics: string[], data: string): { name: string; args: DecodedArg[] } | null {
  const known = EVENTS[(topics[0] ?? '').replace(/^0x/, '').toLowerCase()]
  if (!known) return null
  const words = [...topics.slice(1).map((t) => t.replace(/^0x/, '')), ...((data ?? '').replace(/^0x/, '').match(/.{64}/g) ?? [])]
  if (words.length < known[1].length) return null
  return { name: known[0], args: known[1].map((name, i) => ({ name, type: /amount/.test(name) ? 'number' : name === 'approved' ? 'bool' : 'address', value: word(words[i], /amount/.test(name) ? 'uint256' : name === 'approved' ? 'bool' : 'address') })) }
}
