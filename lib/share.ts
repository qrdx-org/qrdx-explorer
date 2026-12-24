import { DEFAULT_NETWORKS, getActiveNetwork } from '@/lib/qrdx'

/** This page's address (or `path`'s) with the network in it, so it opens on the same chain, from the same node, anywhere. */
export function shareUrl(path?: string): string {
  if (typeof window === 'undefined') return ''
  const net = getActiveNetwork()
  const url = new URL(path ?? window.location.pathname, window.location.origin)
  url.searchParams.set('network', net.type)
  if (net.nodeApiUrl !== DEFAULT_NETWORKS[net.type].nodeApiUrl) url.searchParams.set('api', net.nodeApiUrl)
  if (net.rpcUrl !== `${net.nodeApiUrl}/rpc`) url.searchParams.set('rpc', net.rpcUrl)
  return url.toString()
}
