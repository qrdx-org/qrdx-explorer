import { cn } from '@/lib/utils'

/** Yes from the left, no from the right, and the line yes has to reach. Shares are of all the weight that may vote. */
export function Tally({ yes, no, need, className }: { yes: number; no: number; need: number; className?: string }) {
  const p = (x: number) => `${Math.min(100, Math.max(0, x * 100))}%`
  return (
    <span className={cn('relative block pt-3', className)}>
      <span className="relative block h-2.5 overflow-hidden rounded-full bg-foreground/10">
        <span className={cn('absolute inset-y-0 left-0 rounded-l-full transition-[width] duration-700 ease-out-expo', yes >= need ? 'bg-bid' : 'bg-foreground')} style={{ width: p(yes) }} />
        <span className="absolute inset-y-0 right-0 rounded-r-full bg-ask transition-[width] duration-700 ease-out-expo" style={{ width: p(no) }} />
      </span>
      <span className="absolute bottom-[-3px] top-[9px] w-[2px] bg-foreground ring-2 ring-card" style={{ left: p(need) }} title={`Passes at ${(need * 100).toFixed(2)}%`} />
    </span>
  )
}
