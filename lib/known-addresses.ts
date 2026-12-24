import knownAddressesData from './known-addresses.json'
import { accountId } from './qrdx/account-id'

export interface AddressBadge {
  text: string
  color: string
  bgColor: string
  textColor: string
  borderColor: string
}

export interface KnownAddress {
  name: string
  description: string
  image: string
  badges: AddressBadge[]
  category: 'system' | 'treasury' | 'defi' | 'security' | 'distribution'
  verified: boolean
  featured: boolean
}

export type KnownAddresses = Record<string, KnownAddress>

const knownAddresses: KnownAddresses = knownAddressesData.addresses as KnownAddresses
/** By account, so both of an account's addresses find it. */
let byAccount: Map<string, KnownAddress> | null = null

/**
 * Get metadata for a known address
 */
export function getKnownAddress(address: string): KnownAddress | null {
  if (!address) return null
  byAccount ??= new Map(Object.entries(knownAddresses).map(([a, k]) => [accountId(a), k]))
  return byAccount.get(accountId(address)) ?? null
}

/**
 * Check if an address is a known/special address
 */
export function isKnownAddress(address: string): boolean {
  return getKnownAddress(address) !== null
}

/**
 * Get all known addresses
 */
export function getAllKnownAddresses(): KnownAddresses {
  return knownAddresses
}

/**
 * Get known addresses by category
 */
export function getKnownAddressesByCategory(
  category: KnownAddress['category']
): Record<string, KnownAddress> {
  const filtered: Record<string, KnownAddress> = {}
  
  Object.entries(knownAddresses).forEach(([address, data]) => {
    if (data.category === category) {
      filtered[address] = data
    }
  })
  
  return filtered
}

/**
 * Get featured addresses
 */
export function getFeaturedAddresses(): Record<string, KnownAddress> {
  const filtered: Record<string, KnownAddress> = {}
  
  Object.entries(knownAddresses).forEach(([address, data]) => {
    if (data.featured) {
      filtered[address] = data
    }
  })
  
  return filtered
}

/**
 * Search known addresses by name or description
 */
export function searchKnownAddresses(query: string): Record<string, KnownAddress> {
  const filtered: Record<string, KnownAddress> = {}
  const lowerQuery = query.toLowerCase()
  
  Object.entries(knownAddresses).forEach(([address, data]) => {
    if (
      data.name.toLowerCase().includes(lowerQuery) ||
      data.description.toLowerCase().includes(lowerQuery) ||
      address.toLowerCase().includes(lowerQuery)
    ) {
      filtered[address] = data
    }
  })
  
  return filtered
}

export default knownAddresses
