'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  ReferenceLine
} from 'recharts'
import Link from 'next/link'
import { getSupabase } from '@/lib/supabase-client'
import { formatUSD } from '@/utils/currency'
import { Loader2, TrendingUp, TrendingDown, Minus, ArrowUpRight, BarChart3 } from 'lucide-react'

interface AnalyticsChartProps {
  storeId: string
}

type TimeRange = 'today' | '7d' | '30d' | '90d'
type MetricMode = 'revenue' | 'orders'

interface ChartBucket {
  key: string
  label: string
  fullLabel: string
  revenue: number
  orders: number
  avgTicket: number
}

interface PeriodSummary {
  totalRevenue: number
  prevRevenue: number
  totalOrders: number
  prevOrders: number
  avgTicket: number
  avgPerBucket: number
  avgOrdersPerBucket: number
  peakBucket: ChartBucket | null
  pendingRevenue: number
  pendingCount: number
}

// ============================================================================
// MOTOR TEMPORAL DETERMINISTA: AMERICA/CARACAS (UTC-4 SIN HORARIO DE VERANO)
// ============================================================================
const VET_OFFSET_MS = 4 * 60 * 60 * 1000
const SHORT_MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const SHORT_DAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

const pad2 = (n: number) => String(n).padStart(2, '0')

const toVetClock = (date: Date) => new Date(date.getTime() - VET_OFFSET_MS)

const formatVetDateKey = (vetDate: Date) =>
  `${vetDate.getUTCFullYear()}-${pad2(vetDate.getUTCMonth() + 1)}-${pad2(vetDate.getUTCDate())}`

const vetDateKeyToUtcStartISO = (dateKey: string) =>
  new Date(`${dateKey}T00:00:00-04:00`).toISOString()

const formatHour12 = (hour24: number) => {
  const period = hour24 >= 12 ? 'PM' : 'AM'
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12
  return `${h12}:00 ${period}`
}

const formatCompactUSD = (value: number) => {
  if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`
  if (value >= 1000) return `$${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`
  return `$${Math.round(value)}`
}

const computeDeltaPct = (current: number, previous: number): number | null => {
  if (previous <= 0) {
    return current > 0 ? 100 : null
  }
  return Number((((current - previous) / previous) * 100).toFixed(1))
}

// ============================================================================
// CONTADOR FLUIDO CONTROLADO (120 FPS, INMUNE A RE-RENDERS DE REACT)
// ============================================================================
function AnimatedHeroValue({
  value,
  mode,
  instant = false
}: {
  value: number
  mode: MetricMode
  instant?: boolean
}) {
  const [displayVal, setDisplayVal] = useState<number>(value)
  const prevValueRef = useRef<number>(value)

  useEffect(() => {
    if (instant) {
      prevValueRef.current = value
      setDisplayVal(value)
      return
    }

    const startVal = prevValueRef.current
    const endVal = value
    if (startVal === endVal) {
      setDisplayVal(endVal)
      return
    }

    let frameId: number
    let startTime: number | null = null
    const duration = 520

    const easeOutExpo = (x: number) => (x === 1 ? 1 : 1 - Math.pow(2, -10 * x))

    const step = (ts: number) => {
      if (!startTime) startTime = ts
      const progress = Math.min((ts - startTime) / duration, 1)
      const current = startVal + (endVal - startVal) * easeOutExpo(progress)
      setDisplayVal(current)

      if (progress < 1) {
        frameId = requestAnimationFrame(step)
      } else {
        prevValueRef.current = endVal
        setDisplayVal(endVal)
      }
    }

    frameId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frameId)
  }, [value, instant])

  if (mode === 'orders') {
    const rounded = Math.round(displayVal)
    return (
      <>
        {rounded.toLocaleString('es-VE')}
        <span className="text-sm sm:text-base font-sans font-medium text-neutral-400 ml-1.5">
          {rounded === 1 ? 'pedido' : 'pedidos'}
        </span>
      </>
    )
  }

  return <>{formatUSD(displayVal)}</>
}

export default function AnalyticsChart({ storeId }: AnalyticsChartProps) {
  const supabase = getSupabase()
  const [chartData, setChartData] = useState<ChartBucket[]>([])
  const [summary, setSummary] = useState<PeriodSummary>({
    totalRevenue: 0,
    prevRevenue: 0,
    totalOrders: 0,
    prevOrders: 0,
    avgTicket: 0,
    avgPerBucket: 0,
    avgOrdersPerBucket: 0,
    peakBucket: null,
    pendingRevenue: 0,
    pendingCount: 0
  })

  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState<TimeRange>('7d')
  const [metric, setMetric] = useState<MetricMode>('revenue')
  const [scrubPoint, setScrubPoint] = useState<ChartBucket | null>(null)
  const [isMobileViewport, setIsMobileViewport] = useState(false)

  // Detección limpia de viewport móvil para liberar ancho horizontal del Eje Y en 375px
  useEffect(() => {
    const checkViewport = () => setIsMobileViewport(window.innerWidth < 640)
    checkViewport()
    window.addEventListener('resize', checkViewport, { passive: true })
    return () => window.removeEventListener('resize', checkViewport)
  }, [])

  // Limpiar punto de scrubbing al cambiar de rango o métrica
  useEffect(() => {
    setScrubPoint(null)
  }, [timeRange, metric])

  // 1. MOTOR DE INGESTA Y AGREGACIÓN O(N) EN HORA VENEZUELA (1 SOLA CONSULTA)
  useEffect(() => {
    if (!storeId) return
    let cancelled = false

    const fetchAnalytics = async () => {
      setLoading(true)

      const nowVet = toVetClock(new Date())
      const todayKey = formatVetDateKey(nowVet)

      const periodDays =
        timeRange === 'today' ? 1 : timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90

      // Construimos la ventana doble: periodo actual + periodo anterior equivalente para el % Delta
      const makeShiftedVetDate = (daysAgo: number) => {
        const d = new Date(nowVet.getTime())
        d.setUTCDate(d.getUTCDate() - daysAgo)
        return d
      }

      const currentStartDate = makeShiftedVetDate(periodDays - 1)
      const currentStartKey = formatVetDateKey(currentStartDate)
      const prevStartDate = makeShiftedVetDate(periodDays * 2 - 1)
      const prevStartKey = formatVetDateKey(prevStartDate)

      const { data: orders, error } = await supabase
        .from('orders')
        .select('created_at, total_usd, liquid_amount_usd, status')
        .eq('store_id', storeId)
        .gte('created_at', vetDateKeyToUtcStartISO(prevStartKey))
        .in('status', ['paid', 'shipped', 'completed', 'pending'])

      if (cancelled) return

      if (error || !orders) {
        setChartData([])
        setLoading(false)
        return
      }

      // Inicializar buckets ordenados del periodo actual
      const bucketMap = new Map<string, ChartBucket>()

      if (timeRange === 'today') {
        const currentVetHour = nowVet.getUTCHours()
        const maxHour = Math.max(currentVetHour, 12)
        for (let h = 0; h <= maxHour; h++) {
          const key = `${todayKey}T${pad2(h)}`
          bucketMap.set(key, {
            key,
            label: `${pad2(h)}h`,
            fullLabel: `Hoy, ${formatHour12(h)}`,
            revenue: 0,
            orders: 0,
            avgTicket: 0
          })
        }
      } else {
        for (let i = periodDays - 1; i >= 0; i--) {
          const d = makeShiftedVetDate(i)
          const key = formatVetDateKey(d)
          const dayNum = d.getUTCDate()
          const monthShort = SHORT_MONTHS_ES[d.getUTCMonth()]
          const weekdayShort = SHORT_DAYS_ES[d.getUTCDay()]

          bucketMap.set(key, {
            key,
            label: `${dayNum} ${monthShort}`,
            fullLabel: `${weekdayShort}, ${dayNum} ${monthShort}`,
            revenue: 0,
            orders: 0,
            avgTicket: 0
          })
        }
      }

      let totalRevenue = 0
      let prevRevenue = 0
      let totalOrders = 0
      let prevOrders = 0
      let pendingRevenue = 0
      let pendingCount = 0

      // Pasada única O(N)
      for (const ord of orders as any[]) {
        const ordVet = toVetClock(new Date(ord.created_at))
        const ordDateKey = formatVetDateKey(ordVet)
        const effectiveUsd =
          Number(ord.liquid_amount_usd) > 0
            ? Number(ord.liquid_amount_usd)
            : Number(ord.total_usd || 0)

        const isCurrentPeriod = ordDateKey >= currentStartKey
        const isConfirmed =
          ord.status === 'paid' || ord.status === 'shipped' || ord.status === 'completed'

        if (ord.status === 'pending') {
          if (isCurrentPeriod) {
            pendingRevenue += effectiveUsd
            pendingCount += 1
          }
          continue
        }

        if (!isConfirmed) continue

        if (isCurrentPeriod) {
          totalRevenue += effectiveUsd
          totalOrders += 1

          const targetKey =
            timeRange === 'today'
              ? `${ordDateKey}T${pad2(ordVet.getUTCHours())}`
              : ordDateKey

          const bucket = bucketMap.get(targetKey)
          if (bucket) {
            bucket.revenue += effectiveUsd
            bucket.orders += 1
          }
        } else {
          prevRevenue += effectiveUsd
          prevOrders += 1
        }
      }

      // Finalizar redondeos y encontrar el pico del periodo
      let peakBucket: ChartBucket | null = null
      const bucketsArray: ChartBucket[] = Array.from(bucketMap.values()).map((b) => {
        const cleanRev = Number(b.revenue.toFixed(2))
        const avgT = b.orders > 0 ? Number((cleanRev / b.orders).toFixed(2)) : 0
        const finalized: ChartBucket = { ...b, revenue: cleanRev, avgTicket: avgT }
        if (cleanRev > 0 && (!peakBucket || cleanRev > peakBucket.revenue)) {
          peakBucket = finalized
        }
        return finalized
      })

      const activeBucketsCount = Math.max(1, bucketsArray.length)

      setChartData(bucketsArray)
      setSummary({
        totalRevenue: Number(totalRevenue.toFixed(2)),
        prevRevenue: Number(prevRevenue.toFixed(2)),
        totalOrders,
        prevOrders,
        avgTicket: totalOrders > 0 ? Number((totalRevenue / totalOrders).toFixed(2)) : 0,
        avgPerBucket: Number((totalRevenue / activeBucketsCount).toFixed(2)),
        avgOrdersPerBucket: Number((totalOrders / activeBucketsCount).toFixed(1)),
        peakBucket,
        pendingRevenue: Number(pendingRevenue.toFixed(2)),
        pendingCount
      })
      setLoading(false)
    }

    fetchAnalytics()
    return () => {
      cancelled = true
    }
  }, [storeId, timeRange, supabase])

  const deltaPct = useMemo(() => {
    return metric === 'revenue'
      ? computeDeltaPct(summary.totalRevenue, summary.prevRevenue)
      : computeDeltaPct(summary.totalOrders, summary.prevOrders)
  }, [metric, summary])

  const hasActivity = summary.totalRevenue > 0 || summary.totalOrders > 0
  const referenceLineValue =
    metric === 'revenue' ? summary.avgPerBucket : summary.avgOrdersPerBucket

  const comparisonLabel =
    timeRange === 'today'
      ? 'vs. ayer'
      : timeRange === '7d'
        ? 'vs. 7d ant.'
        : timeRange === '30d'
          ? 'vs. 30d ant.'
          : 'vs. 90d ant.'

  const handleChartScrub = useCallback(
    (state: any) => {
      if (!state) return
      const payloadPoint: ChartBucket | undefined =
        state.activePayload?.[0]?.payload ||
        (typeof state.activeTooltipIndex === 'number'
          ? chartData[state.activeTooltipIndex]
          : undefined)

      if (payloadPoint) {
        setScrubPoint((prev) => (prev?.key === payloadPoint.key ? prev : payloadPoint))
      }
    },
    [chartData]
  )

  const clearScrub = useCallback(() => {
    setScrubPoint(null)
  }, [])

  const heroNumericValue = scrubPoint
    ? metric === 'revenue'
      ? scrubPoint.revenue
      : scrubPoint.orders
    : metric === 'revenue'
      ? summary.totalRevenue
      : summary.totalOrders

  return (
    <div className="bg-white rounded-2xl border border-neutral-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.02)] flex flex-col h-full w-full relative overflow-hidden">
      {/* ===================================================================== */}
      {/* CABECERA BALANCEADA MOBILE-FIRST + SCRUBBING HUD (ESTILO APPLE STOCKS) */}
      {/* ===================================================================== */}
      <div className="px-4 pt-4 pb-3 sm:px-6 sm:pt-6 sm:pb-4 space-y-3.5">
        {/* Fila 1: Título + Conmutador de Métrica ($ / #) + Selector de Rango Compacto */}
        <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-widest text-neutral-500 truncate">
              {metric === 'revenue' ? 'Ingresos Cobrados' : 'Pedidos Cobrados'}
            </h3>

            {/* Micro-Switch Silencioso: Ingresos ($) vs Pedidos (#) */}
            <div className="inline-flex items-center bg-neutral-100/90 p-0.5 rounded-md border border-neutral-200/60 shrink-0">
              <button
                type="button"
                onClick={() => setMetric('revenue')}
                className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded transition-all cursor-pointer ${
                  metric === 'revenue'
                    ? 'bg-white text-neutral-950 shadow-2xs'
                    : 'text-neutral-400 hover:text-neutral-700'
                }`}
                title="Ver curva de Ingresos en USD"
              >
                $
              </button>
              <button
                type="button"
                onClick={() => setMetric('orders')}
                className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded transition-all cursor-pointer ${
                  metric === 'orders'
                    ? 'bg-white text-neutral-950 shadow-2xs'
                    : 'text-neutral-400 hover:text-neutral-700'
                }`}
                title="Ver curva de Volumen de Pedidos"
              >
                #
              </button>
            </div>
          </div>

          {/* Selector de Rango en 1 Línea (Hoy · 7D · 30D · 90D) */}
          <div className="inline-flex items-center bg-neutral-100/90 p-0.5 rounded-lg border border-neutral-200/60 shrink-0">
            {(
              [
                { id: 'today', label: 'Hoy' },
                { id: '7d', label: '7D' },
                { id: '30d', label: '30D' },
                { id: '90d', label: '90D' }
              ] as { id: TimeRange; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeRange(opt.id)}
                className={`px-2 sm:px-2.5 py-1 text-[10px] font-mono font-bold rounded-md transition-all cursor-pointer ${
                  timeRange === opt.id
                    ? 'bg-white text-neutral-950 shadow-2xs'
                    : 'text-neutral-400 hover:text-neutral-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Fila 2: Cifra Protagonista + HUD Reactivo al Scrubbing o Delta Comparativo */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div className="flex items-baseline gap-2.5 flex-wrap min-w-0">
            <span className="text-3xl sm:text-4xl font-mono font-bold tracking-tight text-neutral-950 tabular-nums leading-none">
              <AnimatedHeroValue
                value={heroNumericValue}
                mode={metric}
                instant={Boolean(scrubPoint)}
              />
            </span>

            {scrubPoint ? (
              /* HUD de Scrubbing Activo (Visible arriba en Mobile, nunca tapado por el pulgar) */
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-neutral-950 text-white text-[10px] font-mono font-semibold leading-none">
                <span>{scrubPoint.fullLabel}</span>
                <span className="text-neutral-500">·</span>
                <span className="text-neutral-300 tabular-nums">
                  {metric === 'revenue'
                    ? `${scrubPoint.orders} ${scrubPoint.orders === 1 ? 'ped.' : 'peds.'}`
                    : formatUSD(scrubPoint.revenue)}
                </span>
              </div>
            ) : (
              /* Delta Comparativo contra Período Anterior */
              <div className="inline-flex items-center gap-1.5">
                {deltaPct !== null ? (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold tabular-nums leading-none ${
                      deltaPct > 0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
                        : deltaPct < 0
                          ? 'bg-rose-50 text-rose-700 border-rose-200/60'
                          : 'bg-neutral-100 text-neutral-500 border-neutral-200/60'
                    }`}
                  >
                    {deltaPct > 0 ? (
                      <TrendingUp size={10} strokeWidth={2.5} />
                    ) : deltaPct < 0 ? (
                      <TrendingDown size={10} strokeWidth={2.5} />
                    ) : (
                      <Minus size={10} strokeWidth={2.5} />
                    )}
                    <span>
                      {deltaPct > 0 ? '+' : ''}
                      {deltaPct.toLocaleString('es-VE', { maximumFractionDigits: 1 })}%
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-neutral-100 border border-neutral-200/60 text-neutral-500 text-[10px] font-mono font-semibold leading-none">
                    0%
                  </span>
                )}
                <span className="text-[10px] font-mono text-neutral-400">
                  {comparisonLabel}
                </span>
              </div>
            )}
          </div>

          {/* Etiqueta Discreta del Promedio (Línea Punteada) */}
          {hasActivity && referenceLineValue > 0 && (
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono text-neutral-400 shrink-0 self-start sm:self-end">
              <span className="w-3 border-t border-dashed border-neutral-400" aria-hidden="true" />
              <span>
                Prom.{' '}
                <strong className="text-neutral-600 font-semibold tabular-nums">
                  {metric === 'revenue'
                    ? formatUSD(referenceLineValue)
                    : referenceLineValue.toLocaleString('es-VE', { maximumFractionDigits: 1 })}
                </strong>
                /{timeRange === 'today' ? 'h' : 'd'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* LIENZO RECHARTS (CURVA MONOTONE, SIN PUNTOS ESTÁTICOS Y EDGE-TO-EDGE) */}
      {/* ===================================================================== */}
      <div
        className="flex-1 min-h-[210px] sm:min-h-[260px] w-full relative px-2 sm:px-4 pb-2 select-none"
        onTouchEnd={clearScrub}
        onTouchCancel={clearScrub}
      >
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/75 backdrop-blur-xs z-20 transition-opacity">
            <Loader2 className="animate-spin text-neutral-400" size={20} />
          </div>
        )}

        {!loading && !hasActivity ? (
          /* Estado Vacío Editorial con Propósito (Evita eje Y con $0, $0, $0) */
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 py-8">
            <div className="w-10 h-10 rounded-xl bg-neutral-50 border border-neutral-200/70 flex items-center justify-center text-neutral-400 mb-3">
              <BarChart3 size={17} strokeWidth={1.75} />
            </div>
            <p className="text-xs font-semibold text-neutral-800">
              Aún no hay ventas cobradas en este período
            </p>
            <p className="text-[11px] text-neutral-400 mt-1 max-w-xs leading-relaxed">
              Las ventas aparecerán aquí automáticamente al marcarlas como pagadas o completadas.
            </p>
            {summary.pendingCount > 0 && (
              <Link
                href="/admin/orders"
                className="mt-3.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100/80 border border-amber-200/70 text-amber-800 text-[11px] font-semibold transition-colors"
              >
                <span>
                  Tienes {summary.pendingCount}{' '}
                  {summary.pendingCount === 1 ? 'pedido por confirmar' : 'pedidos por confirmar'} (
                  {formatUSD(summary.pendingRevenue)})
                </span>
                <ArrowUpRight size={12} />
              </Link>
            )}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              onMouseMove={handleChartScrub}
              onMouseLeave={clearScrub}
              margin={{
                top: 12,
                right: isMobileViewport ? 8 : 14,
                left: isMobileViewport ? 8 : 0,
                bottom: 4
              }}
            >
              <defs>
                <linearGradient id="chartGradientObsidian" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#09090B" stopOpacity={0.11} />
                  <stop offset="85%" stopColor="#09090B" stopOpacity={0.01} />
                  <stop offset="100%" stopColor="#09090B" stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid
                vertical={false}
                horizontal={true}
                stroke="#09090B"
                strokeOpacity={0.04}
                strokeWidth={1}
              />

              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
                minTickGap={isMobileViewport ? 28 : 22}
                tick={{
                  fontSize: 10,
                  fill: '#A3A3A3',
                  fontFamily: 'ui-monospace, SFMono-Regular, monospace',
                  fontWeight: 500
                }}
                dy={10}
              />

              <YAxis
                hide={isMobileViewport}
                width={48}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
                tick={{
                  fontSize: 10,
                  fill: '#A3A3A3',
                  fontFamily: 'ui-monospace, SFMono-Regular, monospace',
                  fontWeight: 500
                }}
                tickFormatter={(val) =>
                  metric === 'revenue'
                    ? formatCompactUSD(Number(val))
                    : String(Math.round(Number(val)))
                }
              />

              {referenceLineValue > 0 && (
                <ReferenceLine
                  y={referenceLineValue}
                  stroke="#A3A3A3"
                  strokeDasharray="3 3"
                  strokeOpacity={0.55}
                />
              )}

              <Tooltip
                cursor={{
                  stroke: '#09090B',
                  strokeWidth: 1,
                  strokeDasharray: '3 3',
                  strokeOpacity: 0.25
                }}
                isAnimationActive={false}
                content={({ active, payload }) => {
                  // En móvil (<640px) ocultamos el tooltip flotante para no quedar debajo del pulgar (se lee en el HUD superior)
                  if (!active || !payload || payload.length === 0 || isMobileViewport) return null
                  const point = payload[0]?.payload as ChartBucket | undefined
                  if (!point) return null

                  const primaryVal = metric === 'revenue' ? point.revenue : point.orders
                  const isAboveAvg = referenceLineValue > 0 && primaryVal >= referenceLineValue

                  return (
                    <div className="bg-white/95 backdrop-blur-md px-3.5 py-2.5 rounded-xl shadow-[0_8px_28px_rgba(0,0,0,0.08)] border border-neutral-200/80 flex flex-col gap-1 min-w-[155px]">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-neutral-400">
                          {point.fullLabel}
                        </span>
                        {primaryVal > 0 && (
                          <span
                            className={`text-[8px] font-mono font-bold uppercase ${
                              isAboveAvg ? 'text-emerald-600' : 'text-neutral-400'
                            }`}
                          >
                            {isAboveAvg ? '▲ Prom.' : '▼ Prom.'}
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-mono font-bold text-neutral-950 tabular-nums leading-none">
                        {formatUSD(point.revenue)}
                      </p>

                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-neutral-500 pt-1 border-t border-neutral-100">
                        <span>
                          {point.orders} {point.orders === 1 ? 'pedido' : 'pedidos'}
                        </span>
                        {point.orders > 0 && (
                          <span className="tabular-nums text-neutral-400">
                            AOV {formatUSD(point.avgTicket)}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                }}
              />

           <Area
                isAnimationActive={true}
                animationDuration={650}
                animationEasing="ease-out"
                type="linear"
                dataKey={metric}
                stroke="#09090B"
                strokeWidth={2}
                fill="url(#chartGradientObsidian)"
                dot={
                  chartData.length <= 14
                    ? {
                        r: 3,
                        fill: '#FFFFFF',
                        stroke: '#09090B',
                        strokeWidth: 2
                      }
                    : false
                }
                activeDot={{
                  r: 4.5,
                  fill: '#09090B',
                  stroke: '#FFFFFF',
                  strokeWidth: 2
                }}
                connectNulls={true}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* ===================================================================== */}
      {/* TIRA DE TELEMETRÍA EJECUTIVA (4 KPIs DE CONTEXTO CON HILOS FINOS)     */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-neutral-200/60 bg-neutral-50/40 shrink-0">
        {/* KPI 1: Pedidos Confirmados */}
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b lg:border-b-0 border-r border-neutral-200/60 flex flex-col justify-between min-w-0">
          <span className="text-[9px] font-mono font-semibold uppercase tracking-widest text-neutral-400 truncate">
            Pedidos Cobrados
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-sm sm:text-base font-mono font-bold text-neutral-950 tabular-nums leading-none">
              {summary.totalOrders.toLocaleString('es-VE')}
            </span>
            <span className="text-[10px] text-neutral-400 truncate">
              {timeRange === 'today'
                ? 'hoy'
                : summary.totalOrders === 1
                  ? 'confirmado'
                  : 'confirmados'}
            </span>
          </div>
        </div>

        {/* KPI 2: Ticket Promedio (AOV) */}
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b lg:border-b-0 lg:border-r border-neutral-200/60 flex flex-col justify-between min-w-0">
          <span className="text-[9px] font-mono font-semibold uppercase tracking-widest text-neutral-400 truncate">
            Ticket Promedio
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-sm sm:text-base font-mono font-bold text-neutral-950 tabular-nums leading-none truncate">
              {formatUSD(summary.avgTicket)}
            </span>
            <span className="text-[10px] text-neutral-400 hidden sm:inline">c/u</span>
          </div>
        </div>

        {/* KPI 3: Pico del Período */}
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-r border-neutral-200/60 flex flex-col justify-between min-w-0">
          <span className="text-[9px] font-mono font-semibold uppercase tracking-widest text-neutral-400 truncate">
            {timeRange === 'today' ? 'Hora Pico' : 'Mejor Día'}
          </span>
          <div className="flex items-baseline gap-1.5 mt-1 min-w-0">
            <span className="text-sm sm:text-base font-mono font-bold text-neutral-950 tabular-nums leading-none truncate">
              {summary.peakBucket ? formatUSD(summary.peakBucket.revenue) : '$0,00'}
            </span>
            <span className="text-[10px] font-mono text-neutral-400 truncate">
              {summary.peakBucket ? summary.peakBucket.label : '—'}
            </span>
          </div>
        </div>

        {/* KPI 4: En Tránsito / Por Confirmar (Enlace directo a /admin/orders) */}
        <Link
          href="/admin/orders"
          className="group px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col justify-between min-w-0 hover:bg-neutral-100/60 transition-colors"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[9px] font-mono font-semibold uppercase tracking-widest text-neutral-400 truncate">
              Por Confirmar
            </span>
            <ArrowUpRight
              size={11}
              className="text-neutral-300 group-hover:text-neutral-900 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
            />
          </div>
          <div className="flex items-baseline gap-1.5 mt-1 min-w-0">
            <span
              className={`text-sm sm:text-base font-mono font-bold tabular-nums leading-none truncate ${
                summary.pendingCount > 0 ? 'text-amber-700' : 'text-neutral-950'
              }`}
            >
              {formatUSD(summary.pendingRevenue)}
            </span>
            <span className="text-[10px] font-mono text-neutral-400 truncate">
              {summary.pendingCount > 0 ? `(${summary.pendingCount})` : 'al día'}
            </span>
          </div>
        </Link>
      </div>
    </div>
  )
}