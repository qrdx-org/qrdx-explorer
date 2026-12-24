'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { INK } from '@/components/explorer/common'
import { cn } from '@/lib/utils'

const PAGE = 25

/** An answer as a tree: parts open and close, long lists come a page at a time, and addresses lead to their page. */
export function JsonView({ value }: { value: unknown }) {
  return (
    <div className="font-mono text-xs leading-[1.75]">
      <Node value={value} depth={0} />
    </div>
  )
}

function Node({ name, value, depth }: { name?: string; value: unknown; depth: number }) {
  const branch = value !== null && typeof value === 'object'
  const entries = branch ? (Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value as object)) : []
  const [open, setOpen] = useState(depth < 2 && entries.length < 60)
  const [shown, setShown] = useState(PAGE)
  const label = name !== undefined && <span className="text-muted-foreground">{name}: </span>
  if (!branch)
    return (
      <div className="break-all pl-4">
        {label}
        <Leaf value={value} />
      </div>
    )
  const size = Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`
  if (!entries.length)
    return (
      <div className="pl-4">
        {label}
        <span className="text-muted-foreground">{Array.isArray(value) ? '[]' : '{}'}</span>
      </div>
    )
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-0.5 rounded text-left hover:bg-foreground/[0.05]">
        <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200', open && 'rotate-90')} />
        <span className="truncate">
          {label}
          <span className="text-muted-foreground/70">{size}</span>
        </span>
      </button>
      {open && (
        <div className="ml-[6px] border-l border-foreground/10 pl-2">
          {entries.slice(0, shown).map(([k, v]) => (
            <Node key={k} name={k} value={v} depth={depth + 1} />
          ))}
          {entries.length > shown && (
            <button type="button" onClick={() => setShown((n) => n + PAGE * 4)} className="ml-4 text-muted-foreground underline decoration-foreground/25 underline-offset-4 hover:text-foreground">
              {entries.length - shown} more
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Leaf({ value }: { value: unknown }): ReactNode {
  if (typeof value === 'string') {
    if (/^0x(PQ|PQMS)[0-9a-fA-F]{40,}$/.test(value) || (/^0x[0-9a-fA-F]{40}$/.test(value) && !/^0x0+$/.test(value)))
      return (
        <Link href={`/address/${value}`} data-peek={`address:${value}`} className={INK}>
          {value}
        </Link>
      )
    return <span>&quot;{value}&quot;</span>
  }
  if (value === null) return <span className="text-muted-foreground">null</span>
  return <span className="font-medium">{String(value)}</span>
}
