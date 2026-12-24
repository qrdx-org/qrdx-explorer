/** How figures are written. Display only: exact amounts stay decimal strings (lib/format formatAmount). */

export function fmtNum(v: string | number | null | undefined, max = 4): string {
  if (v === null || v === undefined || v === '') return '—'
  const n = Number(v)
  if (!Number.isFinite(n)) return String(v)
  const a = Math.abs(n)
  if (a !== 0 && a < 0.0001) return a < 1e-7 ? n.toExponential(2).replace('e-', 'e−') : trimZeros(n.toFixed(Math.min(10, 2 - Math.floor(Math.log10(a)))))
  return n.toLocaleString('en-US', { maximumFractionDigits: a >= 1000 ? 2 : max })
}
const trimZeros = (s: string) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s)

export function fmtCompact(v: string | number | null | undefined, prefix = ''): string {
  if (v === null || v === undefined || v === '') return '—'
  const n = Number(v)
  if (!Number.isFinite(n)) return '—'
  const a = Math.abs(n)
  if (a === 0) return `${prefix}0`
  if (a >= 1e18) return `${n < 0 ? '-' : ''}${prefix}${a.toExponential(2)}`
  const [d, s] = a >= 1e15 ? [1e15, 'Q'] : a >= 1e12 ? [1e12, 'T'] : a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'K'] : [1, '']
  return `${n < 0 ? '-' : ''}${prefix}${(a / d).toFixed(a >= 1 ? 2 : 4)}${s}`
}

export function fmtUsd(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—'
  const a = Math.abs(v)
  const sign = v < 0 ? '-' : ''
  if (a >= 1e9) return fmtCompact(v, '$')
  return `${sign}$${a.toLocaleString('en-US', { maximumFractionDigits: a >= 1 ? 2 : a >= 0.01 ? 4 : 8, minimumFractionDigits: a >= 1 ? 2 : 0 })}`
}

export function fmtPct(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '—'
  const n = Number(v)
  return `${n > 0 ? '+' : ''}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
}

export const toneOf = (v: string | number | null | undefined) =>
  v === null || v === undefined || Number(v) === 0 ? 'text-muted-foreground' : Number(v) > 0 ? 'text-bid' : 'text-ask'
