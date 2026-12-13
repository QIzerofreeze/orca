import { useState } from 'react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUsageCost } from '../usage-overview-model'
import { formatTokens } from '../usage-formatters'
import { colors, amount, type DashboardData } from './dashboard-data'

function niceStep(max: number) {
  const raw = max === 0 ? 1 : max / 4
  const unit = 10 ** Math.floor(Math.log10(raw))
  return Math.ceil(raw / unit) * unit
}

export function UsageTrend({ data }: { data: DashboardData }) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [hover, setHover] = useState<number | null>(null)
  const { dates: days, providers, metric, hourly } = data
  const fmt = (n: number) => (metric === 'tokens' ? formatTokens(n, locale) : formatUsageCost(n))
  const series = providers.map((p) => ({
    ...p,
    values: days.map((d) => {
      const totals = d.series.get(p.id)
      if (metric === 'cost' && totals?.unpriced && !totals.priced) {
        return null
      }
      return totals ? amount(totals, metric) : 0
    })
  }))
  const step = niceStep(
    series.reduce((max, s) => s.values.reduce<number>((m, v) => Math.max(m, v ?? 0), max), 0)
  )
  const x = (i: number) => (days.length < 2 ? 50 : (100 * i) / (days.length - 1))
  const y = (v: number) => 100 - (25 * v) / step
  const hovered = hover !== null ? days[hover] : null
  const tickCount = days.length === 7 ? 4 : 5
  const dateFormat = new Intl.DateTimeFormat(
    locale,
    hourly
      ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
      : { month: 'short', day: 'numeric' }
  )
  const title =
    metric === 'tokens'
      ? hourly
        ? t('forkUsage.hourly', 'Hourly processed tokens')
        : t('forkUsage.daily', 'Daily processed tokens')
      : hourly
        ? t('forkUsage.hourlyCost', 'Hourly cost')
        : t('forkUsage.dailyCost', 'Daily cost')
  return (
    <section className="min-w-0 space-y-3">
      <h3 className="text-sm font-medium">{title}</h3>
      <div className="flex gap-2 text-3xs tabular-nums text-muted-foreground">
        <div className="relative h-56 w-11 shrink-0" aria-hidden>
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: `${y(i * step)}%` }}
            >
              {i === 0 ? '0' : fmt(i * step)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            className="relative h-56"
            onPointerLeave={() => setHover(null)}
            onPointerMove={(event) => {
              const rect = event.currentTarget.getBoundingClientRect()
              setHover(
                Math.max(
                  0,
                  Math.min(
                    days.length - 1,
                    Math.round(((event.clientX - rect.left) / rect.width) * (days.length - 1))
                  )
                )
              )
            }}
          >
            <svg
              role="img"
              aria-label={title}
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="h-full w-full overflow-visible"
            >
              {[0, 25, 50, 75, 100].map((v) => (
                <line
                  key={v}
                  x1={0}
                  y1={v}
                  x2={100}
                  y2={v}
                  stroke="currentColor"
                  className="text-border"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {series.map((s) => {
                if (!amount(s.totals, metric) || days.length < 2) {
                  return null
                }
                const segments: { start: number; points: string[] }[] = []
                s.values.forEach((v, i) => {
                  if (v === null) {
                    return
                  }
                  if (i === 0 || s.values[i - 1] === null) {
                    segments.push({ start: i, points: [] })
                  }
                  segments.at(-1)?.points.push(`${x(i)} ${y(v)}`)
                })
                return segments.map(({ start, points }) => {
                  const end = start + points.length - 1
                  const line = `M${points.join(' L')}`
                  return (
                    <g key={`${s.id}-${start}`} style={{ color: colors[s.id] }}>
                      <path
                        d={`${line} L${x(end)} 100 L${x(start)} 100 Z`}
                        fill="currentColor"
                        fillOpacity={0.12}
                      />
                      <path
                        d={points.length === 1 ? `${line}h0.01` : line}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    </g>
                  )
                })
              })}
            </svg>
            {!data.total.priced && (metric === 'cost' || !data.total.unpriced) && (
              <span className="absolute inset-0 flex items-center justify-center text-xs">
                <span className="bg-background px-2">
                  {metric === 'cost' && data.total.unpriced
                    ? t('forkUsage.unpriced', 'Unpriced')
                    : t('forkUsage.empty', 'No activity in this window.')}
                </span>
              </span>
            )}

            {hovered && hover !== null && (
              <div
                className="pointer-events-none absolute inset-y-0 border-l border-foreground/30"
                style={{ left: `${x(hover)}%` }}
              >
                {series.map(
                  (s) =>
                    s.values[hover] !== null && (
                      <span
                        key={s.id}
                        className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-background"
                        style={{
                          top: `${y(s.values[hover] ?? 0)}%`,
                          backgroundColor: colors[s.id]
                        }}
                      />
                    )
                )}
                <div
                  className={`absolute top-2 z-10 space-y-1 rounded-md border bg-popover p-3 text-xs whitespace-nowrap text-popover-foreground shadow-floating ${
                    x(hover) > 50 ? 'right-2' : 'left-2'
                  }`}
                >
                  <div className="font-medium">
                    {hovered.date.toLocaleString(
                      locale,
                      hourly
                        ? { month: 'short', day: 'numeric', hour: 'numeric', minute: 'numeric' }
                        : { month: 'short', day: 'numeric' }
                    )}
                  </div>
                  {series.map((s) => (
                    <div key={s.id} className="flex items-center gap-2">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: colors[s.id] }}
                      />
                      {s.label}
                      <span className="ml-auto pl-2">
                        {s.values[hover] === null
                          ? '—'
                          : metric === 'tokens'
                            ? s.values[hover].toLocaleString(locale)
                            : fmt(s.values[hover])}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between gap-3 border-t pt-1">
                    {t('forkUsage.total', 'Total')}
                    <span>
                      {metric === 'tokens'
                        ? amount(hovered.totals, metric).toLocaleString(locale)
                        : !hovered.totals.priced && hovered.totals.unpriced
                          ? '—'
                          : fmt(hovered.totals.cost)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="relative mt-2 h-4">
            {Array.from({ length: tickCount }, (_, i) => {
              const index = Math.round((i * (days.length - 1)) / (tickCount - 1))
              const point = days[index]
              return (
                <time
                  key={point.date.getTime()}
                  dateTime={point.date.toISOString()}
                  className="absolute whitespace-nowrap"
                  style={{
                    left: `${x(index)}%`,
                    transform:
                      i === 0
                        ? undefined
                        : i === tickCount - 1
                          ? 'translateX(-100%)'
                          : 'translateX(-50%)'
                  }}
                >
                  {dateFormat.format(point.date)}
                </time>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
