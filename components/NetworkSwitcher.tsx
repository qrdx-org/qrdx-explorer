'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Collapse, Menu, RollingNumber } from '@/components/motion'
import { DEFAULT_NETWORKS, getActiveNetwork, getNodeHealth, NETWORK_STORAGE_KEY, normalizeNetworkConfig, rpcCall, type NetworkConfig, type NetworkType } from '@/lib/qrdx'
import { cn } from '@/lib/utils'

const CUSTOM_CONFIGS_KEY = 'qrdx-custom-configs'
const NETWORK_ORDER: NetworkType[] = ['mainnet', 'testnet', 'local']
const NAMES: Record<NetworkType, { short: string; text: string }> = {
  mainnet: { short: 'Mainnet', text: 'The live network' },
  testnet: { short: 'Testnet', text: 'The public test network: coins have no value' },
  local: { short: 'Your node', text: 'A node you run yourself' },
}

interface ProbeResult {
  checking: boolean
  online: boolean
  ready: boolean
  version: string | null
  height: number | null
  ms: number | null
  chainId: number | null
}
const IDLE_PROBE: ProbeResult = { checking: true, online: false, ready: false, version: null, height: null, ms: null, chainId: null }

function loadCustomConfigs(): Record<NetworkType, NetworkConfig> {
  try {
    const saved = localStorage.getItem(CUSTOM_CONFIGS_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<Record<NetworkType, NetworkConfig>>
      return Object.fromEntries(
        NETWORK_ORDER.map((type) => [
          type,
          parsed[type]?.nodeApiUrl ? normalizeNetworkConfig({ ...DEFAULT_NETWORKS[type], ...parsed[type]!, type }) : DEFAULT_NETWORKS[type],
        ]),
      ) as Record<NetworkType, NetworkConfig>
    }
  } catch {
    // ignore corrupt storage
  }
  return { ...DEFAULT_NETWORKS }
}

/** Which network the explorer reads, from which node. Opening it asks each node how it is. */
export default function NetworkSwitcher() {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<NetworkType | null>(null)
  const [configs, setConfigs] = useState<Record<NetworkType, NetworkConfig>>(DEFAULT_NETWORKS)
  const [editing, setEditing] = useState<NetworkType | null>(null)
  const [probes, setProbes] = useState<Record<NetworkType, ProbeResult>>({ mainnet: IDLE_PROBE, testnet: IDLE_PROBE, local: IDLE_PROBE })

  useEffect(() => {
    const custom = loadCustomConfigs()

    // Shared links carry ?network=…&api=… (see lib/share.ts).
    const params = new URLSearchParams(window.location.search)
    const networkParam = params.get('network') as NetworkType | null
    if (networkParam && NETWORK_ORDER.includes(networkParam)) {
      const api = params.get('api')
      const rpc = params.get('rpc')
      const config = normalizeNetworkConfig({
        ...custom[networkParam],
        ...(api ? { nodeApiUrl: api } : {}),
        ...(rpc ? { rpcUrl: rpc } : { rpcUrl: api ? '' : custom[networkParam].rpcUrl }),
        type: networkParam,
      })
      custom[networkParam] = config
      localStorage.setItem(CUSTOM_CONFIGS_KEY, JSON.stringify(custom))
      localStorage.setItem(NETWORK_STORAGE_KEY, JSON.stringify(config))
    }

    setConfigs(custom)
    setSelected(getActiveNetwork().type)
  }, [])

  const probe = useCallback(async (type: NetworkType, config: NetworkConfig) => {
    setProbes((prev) => ({ ...prev, [type]: { ...prev[type], checking: true } }))
    const from = performance.now()
    let ms: number | null = null
    const [health, chainId] = await Promise.all([
      getNodeHealth(config.nodeApiUrl).then((h) => ((ms = Math.round(performance.now() - from)), h)),
      rpcCall<string>('eth_chainId', [], { baseUrl: config.nodeApiUrl, timeoutMs: 6000 }).catch(() => null),
    ])
    setProbes((prev) => ({
      ...prev,
      [type]: { checking: false, online: health.online, ready: health.ready, version: health.version, height: health.readyHeight, ms, chainId: chainId ? parseInt(chainId, 16) : null },
    }))
  }, [])

  useEffect(() => {
    if (!open) return
    NETWORK_ORDER.forEach((type) => void probe(type, configs[type]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const connect = (type: NetworkType) => {
    const config = normalizeNetworkConfig(configs[type])
    const nextConfigs = { ...configs, [type]: config }
    localStorage.setItem(CUSTOM_CONFIGS_KEY, JSON.stringify(nextConfigs))
    localStorage.setItem(NETWORK_STORAGE_KEY, JSON.stringify(config))
    setSelected(type)
    setOpen(false)
    // Drop share-link params so the stored selection wins after reload.
    const url = new URL(window.location.href)
    ;['network', 'api', 'rpc'].forEach((p) => url.searchParams.delete(p))
    window.location.replace(url.toString())
  }

  const updateUrl = (type: NetworkType, field: 'nodeApiUrl' | 'rpcUrl', value: string) => {
    setConfigs((prev) => ({ ...prev, [type]: { ...prev[type], [field]: value } }))
  }

  return (
    <Menu
      open={open}
      onOpenChange={setOpen}
      align="end"
      label="Network"
      className="w-[min(22rem,calc(100vw-1rem))]"
      trigger={
        <button type="button" className="press flex h-8 items-center gap-1.5 rounded-full border border-foreground/15 pl-3 pr-2 text-[13px] font-medium hover:border-foreground/40">
          <span className={cn('h-1.5 w-1.5 rounded-full', selected === 'mainnet' ? 'bg-foreground' : 'bg-warn')} />
          {selected ? NAMES[selected].short : 'Network'}
          <ChevronDown className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform duration-500 ease-out-expo', open && 'rotate-180')} />
        </button>
      }
    >
      {NETWORK_ORDER.map((type) => {
        const config = configs[type]
        const r = probes[type]
        const on = selected === type
        return (
          <div key={type} className={cn('rounded-lg transition-colors', on ? 'bg-foreground/[0.06]' : 'hover:bg-foreground/[0.04]')}>
            <div className="flex items-start gap-3 px-3 py-2.5">
              <button type="button" onClick={() => !on && connect(type)} aria-current={on ? 'true' : undefined} className="min-w-0 flex-1 text-left focus-visible:-outline-offset-2">
                <span className="flex items-center gap-2 text-sm font-medium">
                  {NAMES[type].short}
                  {on && <span className="rounded-full bg-foreground px-1.5 text-[10px] leading-4 text-background">reading</span>}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{NAMES[type].text}</span>
                <span className="num mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', r.checking ? 'animate-pulse bg-muted-foreground' : !r.online ? 'bg-ask' : r.ready ? 'bg-bid' : 'bg-warn')} />
                  {r.checking && r.ms === null ? (
                    'Asking the node…'
                  ) : !r.online ? (
                    'No answer'
                  ) : (
                    <span className="truncate">
                      {r.height != null && <RollingNumber value={`#${r.height.toLocaleString('en-US')}`} />}
                      {r.ms != null && ` · ${r.ms} ms`}
                      {r.version && ` · v${r.version}`}
                      {r.chainId && ` · chain ${r.chainId}`}
                    </span>
                  )}
                </span>
              </button>
              <button type="button" aria-expanded={editing === type} onClick={() => setEditing((e) => (e === type ? null : type))} className="press rounded-full px-2 py-1 text-xs text-muted-foreground hover:bg-foreground/[0.07] hover:text-foreground">
                {editing === type ? 'Close' : 'Edit'}
              </button>
            </div>
            <Collapse open={editing === type} className="space-y-3 px-3 pb-3">
              <div>
                <Label htmlFor={`${type}-api`} className="text-xs text-muted-foreground">
                  Node address
                </Label>
                <Input id={`${type}-api`} type="url" value={config.nodeApiUrl} onChange={(e) => updateUrl(type, 'nodeApiUrl', e.target.value)} className="mt-1.5 h-9 font-mono md:text-xs" placeholder="http://127.0.0.1:3007" />
              </div>
              <div>
                <Label htmlFor={`${type}-rpc`} className="text-xs text-muted-foreground">
                  JSON-RPC address, if it is elsewhere
                </Label>
                <Input id={`${type}-rpc`} type="url" value={config.rpcUrl} onChange={(e) => updateUrl(type, 'rpcUrl', e.target.value)} className="mt-1.5 h-9 font-mono md:text-xs" placeholder={`${config.nodeApiUrl}/rpc`} />
              </div>
              <div className="flex gap-2">
                <Button size="sm" className="flex-1" onClick={() => connect(type)}>
                  Read this node
                </Button>
                <Button size="sm" variant="outline" onClick={() => void probe(type, normalizeNetworkConfig(config))}>
                  Test
                </Button>
                <Button size="sm" variant="ghost" onClick={() => (setConfigs((prev) => ({ ...prev, [type]: DEFAULT_NETWORKS[type] })), setEditing(null))}>
                  Reset
                </Button>
              </div>
            </Collapse>
          </div>
        )
      })}
    </Menu>
  )
}
