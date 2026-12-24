import { ArrowDownLeft, ArrowUpRight, Braces, Coins, Droplets, Radio, Repeat, ShieldCheck, UserRound, X, type LucideIcon } from 'lucide-react'
import { familyOf, type Family } from '@/lib/ops'
import type { IndexedTx } from '@/lib/qrdx/indexed'
import { cn } from '@/lib/utils'

const ICONS: Record<Family, LucideIcon> = { trade: Repeat, move: ArrowUpRight, pool: Droplets, create: Coins, stake: ShieldCheck, account: UserRound, evm: Braces, vote: Radio }

/** What kind of transaction this is, as a mark; a failed one carries a cross. `into`: it came in to the account being read. */
export function TxGlyph({ tx, into, size = 28, className }: { tx: Pick<IndexedTx, 'kind' | 'op' | 'status'>; into?: boolean; size?: number; className?: string }) {
  const Icon = into && familyOf(tx) === 'move' ? ArrowDownLeft : ICONS[familyOf(tx)]
  const failed = tx.status === 'failed'
  return (
    <span aria-hidden className={cn('relative inline-flex shrink-0 items-center justify-center rounded-full bg-foreground/[0.06]', failed ? 'text-muted-foreground' : 'text-foreground', className)} style={{ width: size, height: size }}>
      <Icon style={{ width: size * 0.48, height: size * 0.48 }} strokeWidth={1.75} />
      {failed && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-ask text-background ring-2 ring-card">
          <X className="h-2.5 w-2.5" strokeWidth={3} />
        </span>
      )}
    </span>
  )
}
