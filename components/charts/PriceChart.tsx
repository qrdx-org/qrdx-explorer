'use client'

import { useEffect, useRef, useState } from 'react'
import { useTheme } from 'next-themes'
import { AreaSeries, CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineStyle, createChart, type AutoscaleInfo, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts'
import { Segment, Shimmer } from '@/components/motion'
import { getCandles, type MarketCandle } from '@/lib/qrdx/indexed'
import { getActiveNetwork } from '@/lib/qrdx/client'
import { inv, n18 } from '@/lib/math/decimal'
import { cn } from '@/lib/utils'

const INTERVALS = ['5m', '15m', '1h', '4h', '1d'] as const
const SECONDS: Record<string, number> = { '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400 }

export function cssColor(name: string, alpha = 1): string {
  if (typeof window === 'undefined') return `rgba(128,128,128,${alpha})`
  const m = /([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/.exec(getComputedStyle(document.documentElement).getPropertyValue(name))
  if (!m) return `rgba(128,128,128,${alpha})`
  const [h, s, l] = [Number(m[1]), Number(m[2]) / 100, Number(m[3]) / 100]
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))))
  return `rgba(${f(0)},${f(8)},${f(4)},${alpha})`
}

interface Row {
  t: number
  o: number
  h: number
  l: number
  c: number
  v: number
}

/** Node candles in the requested orientation, continuous: quiet intervals carry the close. */
function orient(rows: MarketCandle[], invert: boolean, seconds: number): Row[] {
  const out: Row[] = []
  const val = (x: string) => Number(invert ? (inv(n18(x)) ?? '0') : n18(x))
  let prev: Row | null = null
  const end = Math.floor(Date.now() / 1000 / seconds) * seconds
  let i = 0
  if (!rows.length) return out
  for (let t = rows[0].time; t <= end && out.length < 5000; t += seconds) {
    const r = rows[i]
    if (r && r.time === t) {
      prev = invert
        ? { t, o: val(r.open), h: val(r.low), l: val(r.high), c: val(r.close), v: Number(r.quote_volume) }
        : { t, o: val(r.open), h: val(r.high), l: val(r.low), c: val(r.close), v: Number(r.volume) }
      out.push(prev)
      i++
    } else if (prev) out.push({ t, o: prev.c, h: prev.c, l: prev.c, c: prev.c, v: 0 })
    while (rows[i] && rows[i].time < t) i++
  }
  return out
}

function decimals(x: number): number {
  const a = Math.abs(x)
  if (!a) return 2
  if (a >= 1000) return 2
  if (a >= 1) return 4
  return Math.min(12, -Math.floor(Math.log10(a)) + 4)
}

/**
 * OHLCV from the node's market data (market_getCandles): every trade by block
 * time, book fills and pool swaps alike. `invert` shows the pair the other way
 * round (e.g. a token priced in QRDX when the node quotes QRDX per token).
 */
/**
 * The highest price worth making room for, when a few trades lie so far above the rest that drawing them
 * whole would press everything else flat. Judged by where candles opened and closed, since one stray trade
 * makes a long wick but seldom moves a close; wicks within reach of those still count.
 */
function usual(rows: Row[]): { lo: number; hi: number } | null {
  if (rows.length < 8) return null
  const bodies = rows.flatMap((r) => [r.o, r.c]).sort((a, b) => a - b)
  const top = bodies[Math.round((bodies.length - 1) * 0.95)]
  const highest = rows.reduce((m, r) => Math.max(m, r.h), 0)
  const near = rows.reduce((m, r) => (r.h <= top * 2.5 ? Math.max(m, r.h) : m), top)
  return highest > near * 3 ? { lo: rows.reduce((m, r) => Math.min(m, r.l), Infinity), hi: near * 1.05 } : null
}

/** The trade API's candles in dollars (`?unit=usd`, qrdx-trade spotCandlesUsd), as chart rows. */
async function usdCandles(base: string, quote: string, interval: string): Promise<{ rows: Row[]; label: string } | null> {
  const api = getActiveNetwork().tradeApiUrl
  if (!api) return null
  const seg = (a: string) => (a.toUpperCase() === 'QRDX' ? 'qrdx' : a.toLowerCase())
  const res = await fetch(`${api}/markets/${seg(base)}/${seg(quote)}/candles?interval=${interval}&limit=300&unit=usd`, { cache: 'no-store' })
  if (!res.ok) return null
  const body = (await res.json()) as { kind: string; label: string; candles: { t: number; o: string; h: string; l: string; c: string; v: string }[] }
  if (body.kind === 'none') return null
  return { label: body.label, rows: body.candles.map((c) => ({ t: c.t, o: +c.o, h: +c.h, l: +c.l, c: +c.c, v: +c.v })) }
}

export function PriceChart({
  market,
  invert = false,
  label,
  height = 320,
  usd,
}: {
  market: string
  invert?: boolean
  label: string
  height?: number
  /** The pair as a base and quote asset (token address or QRDX): offers the chart in dollars, from the trade API. */
  usd?: { base: string; quote: string; quoteSymbol: string }
}) {
  const [unit, setUnit] = useState<'quote' | 'usd'>('quote')
  const [usdLabel, setUsdLabel] = useState<string | null>(null)
  const [interval, setInterval_] = useState<(typeof INTERVALS)[number]>('1h')
  const [kind, setKind] = useState<'candles' | 'line'>('candles')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [hover, setHover] = useState<Row | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<IChartApi | null>(null)
  const series = useRef<{ c: ISeriesApi<'Candlestick'>; a: ISeriesApi<'Area'>; v: ISeriesApi<'Histogram'> } | null>(null)
  const byTime = useRef(new Map<number, Row>())
  // The range drawn: one freak trade would otherwise press every other candle flat.
  const range = useRef<{ lo: number; hi: number } | null>(null)
  const [cut, setCut] = useState(false)
  const placed = useRef('')
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    let live = true
    setRows(null)
    const load = () =>
      unit === 'usd' && usd
        ? usdCandles(usd.base, usd.quote, interval).then((r) => {
            if (!live) return
            setUsdLabel(r?.label ?? null)
            setRows(r?.rows ?? [])
          })
        : getCandles(market, interval, 500).then((r) => live && setRows(orient(r, invert, SECONDS[interval])))
    load().catch(() => live && setRows([]))
    const t = setInterval(() => {
      load().catch(() => undefined)
    }, 10_000)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [market, interval, invert, unit, usd?.base, usd?.quote]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!box.current) return
    const c = createChart(box.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: cssColor('--muted-foreground'), fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: cssColor('--border', 0.45) }, horzLines: { color: cssColor('--border', 0.45) } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: cssColor('--muted-foreground', 0.5), style: LineStyle.Dashed, labelBackgroundColor: cssColor('--foreground') },
        horzLine: { color: cssColor('--muted-foreground', 0.5), style: LineStyle.Dashed, labelBackgroundColor: cssColor('--foreground') },
      },
      rightPriceScale: { borderColor: cssColor('--border') },
      timeScale: { borderColor: cssColor('--border'), timeVisible: true, secondsVisible: false },
    })
    const cs = c.addSeries(CandlestickSeries, { upColor: cssColor('--bid'), downColor: cssColor('--ask'), wickUpColor: cssColor('--bid'), wickDownColor: cssColor('--ask'), borderVisible: false })
    const as = c.addSeries(AreaSeries, { lineColor: cssColor('--foreground'), topColor: cssColor('--foreground', 0.18), bottomColor: cssColor('--foreground', 0), lineWidth: 2, visible: false })
    const vs = c.addSeries(HistogramSeries, { priceScaleId: 'v', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false })
    c.priceScale('v').applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } })
    c.subscribeCrosshairMove((p) => setHover(typeof p.time === 'number' ? (byTime.current.get(p.time) ?? null) : null))
    const fit = (original: () => AutoscaleInfo | null): AutoscaleInfo | null => {
      const all = original()
      if (!all?.priceRange || !range.current) return all
      const { lo, hi } = range.current
      return { ...all, priceRange: { minValue: Math.max(all.priceRange.minValue, lo), maxValue: Math.min(all.priceRange.maxValue, hi) } }
    }
    cs.applyOptions({ autoscaleInfoProvider: fit })
    as.applyOptions({ autoscaleInfoProvider: fit })
    chart.current = c
    placed.current = ''
    series.current = { c: cs, a: as, v: vs }
    return () => {
      c.remove()
      chart.current = null
      series.current = null
    }
  }, [resolvedTheme])

  useEffect(() => {
    series.current?.c.applyOptions({ visible: kind === 'candles' })
    series.current?.a.applyOptions({ visible: kind === 'line' })
  }, [kind, resolvedTheme])

  useEffect(() => {
    const s = series.current
    if (!s || !rows) return
    byTime.current = new Map(rows.map((r) => [r.t, r]))
    range.current = usual(rows)
    setCut(!!range.current)
    const dp = decimals(rows[rows.length - 1]?.c ?? 1)
    const fmt = { type: 'price' as const, precision: dp, minMove: Math.pow(10, -dp) }
    s.c.applyOptions({ priceFormat: fmt })
    s.a.applyOptions({ priceFormat: fmt })
    s.c.setData(rows.map((r) => ({ time: r.t as UTCTimestamp, open: r.o, high: r.h, low: r.l, close: r.c })))
    s.a.setData(rows.map((r) => ({ time: r.t as UTCTimestamp, value: r.c })))
    s.v.setData(rows.map((r) => ({ time: r.t as UTCTimestamp, value: r.v, color: r.c >= r.o ? cssColor('--bid', 0.3) : cssColor('--ask', 0.3) })))
    // Placed once per chart: a later reading must not undo where the reader has moved it.
    const key = `${market}|${interval}|${unit}`
    if (!rows.length || placed.current === key) return
    placed.current = key
    const time = chart.current?.timeScale()
    if (rows.length > 80) time?.fitContent()
    else {
      time?.applyOptions({ barSpacing: Math.min(26, Math.max(9, (time.width() || 0) / (rows.length + 4))) })
      time?.scrollToRealTime()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, resolvedTheme])

  const shown = hover ?? rows?.[rows.length - 1] ?? null
  const dp = decimals(shown?.c ?? 1)
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2 sm:px-4">
        <Segment quiet size="xs" label="A candle is" value={interval} onChange={setInterval_} options={INTERVALS.map((i) => ({ value: i, label: i }))} />
        <Segment
          quiet
          size="xs"
          label="Kind of chart"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'candles', label: 'Candles' },
            { value: 'line', label: 'Line' },
          ]}
        />
        {usd && usd.quoteSymbol.toUpperCase() !== 'USD' && (
          <Segment
            quiet
            size="xs"
            label="Price in"
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'quote', label: usd.quoteSymbol },
              { value: 'usd', label: 'Dollars' },
            ]}
          />
        )}
        <span className="ml-auto truncate text-xs text-muted-foreground">{unit === 'usd' && usd ? (usdLabel ?? 'No dollar price for this pair') : label}</span>
      </div>
      <div className="relative" style={{ height }}>
        <div ref={box} className="absolute inset-0" />
        {shown && (
          <div className="num pointer-events-none absolute left-3 right-20 top-2.5 z-10 flex flex-wrap items-start gap-x-3 text-[11px] text-muted-foreground [&>*]:rounded [&>*]:bg-card/75 [&>*]:px-1">
            {hover && <span>{new Date(hover.t * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>}
            {(
              [
                ['o', 'open'],
                ['h', 'high'],
                ['l', 'low'],
                ['c', 'close'],
              ] as const
            ).map(([k, word]) => (
              // A phone shows all four only for the bar being touched.
              <span key={k} className={cn(!hover && k !== 'c' && 'hidden sm:block')}>
                {word} <span className={shown.c >= shown.o ? 'text-bid' : 'text-ask'}>{shown[k].toFixed(dp)}</span>
              </span>
            ))}
            {cut && <p>A few trades were far off the rest and run out of the chart.</p>}
          </div>
        )}
        {rows && !rows.length && <div className="absolute inset-0 flex items-center justify-center text-[13px] text-muted-foreground">No trades on this market yet.</div>}
        {!rows && <Shimmer className="absolute inset-4 rounded-lg" />}
      </div>
    </div>
  )
}
