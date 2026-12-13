import { useEffect, useMemo, useState } from 'react'
import { BarChart3, ChevronDown, RefreshCw } from 'lucide-react'
import { type LocalProvider, processed } from '../../../../../shared/diagnostics/local-usage'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem
} from '@/components/ui/dropdown-menu'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUsageCost } from '../usage-overview-model'
import { formatTokens } from '../usage-formatters'
import {
  amount,
  money,
  buildDashboard,
  colors,
  labels,
  type Range,
  type Metric,
  type DashboardData
} from './dashboard-data'
import { useLocalReport } from './local-report-store'
import { UsageTrend } from './UsageTrend'

function Segments<T extends string>({
  label,
  value,
  options,
  change
}: {
  label: string
  value: T
  options: [T, string][]
  change: (v: T) => void
}) {
  return (
    <ToggleGroup
      type="single"
      variant="segmented-pill"
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        const match = options.find(([id]) => id === next)
        if (match) {
          change(match[0])
        }
      }}
    >
      {options.map(([key, title]) => (
        <ToggleGroupItem className="h-6" key={key} value={key}>
          {title}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
function Breakdown({ data }: { data: DashboardData }) {
  const t = useTranslate(),
    locale = useIntlLocale()
  const [mode, setMode] = useState<'model' | 'time'>('model')
  const [expanded, setExpanded] = useState(false)
  const { metric, models, total, providers, dates, hourly } = data
  const time = t('forkUsage.time', 'Time'),
    model = t('forkUsage.model', 'Model')
  const title = t('forkUsage.breakdown', 'Breakdown')
  const timeFormat = new Intl.DateTimeFormat(
    locale,
    hourly
      ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { month: 'short', day: 'numeric' }
  )
  const rows = mode === 'time' ? dates.toReversed() : models
  return (
    <section className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium">{title}</h3>
        <Segments
          label={title}
          value={mode}
          change={(v) => {
            setMode(v)
            setExpanded(false)
          }}
          options={[
            ['model', model],
            ['time', time]
          ]}
        />
      </div>
      <div className="scrollbar-sleek overflow-x-auto">
        <table
          aria-label={title}
          className="w-full text-right text-sm whitespace-nowrap tabular-nums [&_td]:px-2 [&_td]:py-2.5 [&_th]:px-2 [&_th]:py-2 [&_th]:font-normal"
        >
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th className="text-left">{mode === 'model' ? model : time}</th>
              {mode === 'time' ? (
                providers.map((p) => <th key={p.id}>{p.label}</th>)
              ) : (
                <th>{t('forkUsage.share', 'Share')}</th>
              )}
              <th>{t('forkUsage.cost', 'Cost')}</th>
              <th>{t('forkUsage.tokens', 'Tokens')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, expanded ? undefined : 8).map((row) => {
              const share = amount(total, metric)
                ? amount(row.totals, metric) / amount(total, metric)
                : 0
              return (
                <tr
                  key={'date' in row ? row.date.getTime() : `${row.provider}:${row.label}`}
                  className="border-b border-border/60 last:border-0 hover:bg-accent/40"
                >
                  {'date' in row ? (
                    <>
                      <td className="text-left">{timeFormat.format(row.date)}</td>
                      {providers.map((p) => {
                        const v = row.series.get(p.id)
                        return (
                          <td key={p.id} className="text-muted-foreground">
                            {v
                              ? metric === 'tokens'
                                ? formatTokens(processed(v), locale)
                                : money(v)
                              : '—'}
                          </td>
                        )
                      })}
                    </>
                  ) : (
                    <>
                      <td className="w-full min-w-36 text-left">
                        <div className="flex items-center gap-2">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: colors[row.provider] }}
                          />
                          <span className="whitespace-normal break-all">{row.label}</span>
                          <span className="hidden text-2xs text-muted-foreground @lg:inline">
                            {labels[row.provider]}
                          </span>
                        </div>
                        <div className="mt-1.5 ml-4 h-0.5 max-w-48 rounded-full bg-muted">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${share * 100}%`,
                              backgroundColor: colors[row.provider]
                            }}
                          />
                        </div>
                      </td>
                      <td className="text-muted-foreground">
                        {metric === 'cost' && !row.totals.priced
                          ? '—'
                          : `${(100 * share).toFixed(1)}%`}
                      </td>
                    </>
                  )}
                  <td>{money(row.totals)}</td>
                  <td>{processed(row.totals).toLocaleString(locale)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!rows.length && (
          <p className="py-6 text-center text-xs text-muted-foreground">
            {t('forkUsage.empty', 'No activity in this window.')}
          </p>
        )}
      </div>
      {rows.length > 8 && (
        <Button variant="ghost-muted" size="xs" onClick={() => setExpanded(!expanded)}>
          {expanded ? t('forkUsage.collapse', 'Show less') : t('forkUsage.expand', 'Show all')}
        </Button>
      )}
    </section>
  )
}

function Summary({ data }: { data: DashboardData }) {
  const t = useTranslate(),
    locale = useIntlLocale()
  const { total, providers, metric } = data
  const tokens = (n: number) => formatTokens(n, locale)
  const count = processed(total)
  const totals = [
    [t('forkUsage.processed', 'Processed tokens'), tokens(count)],
    [t('forkUsage.cached', 'Cached input'), tokens(total.read)],
    [t('forkUsage.input', 'Uncached input'), tokens(total.input)],
    [t('forkUsage.output', 'Output'), tokens(total.output)],
    [
      t('forkUsage.savings', 'Cache savings'),
      !total.priced && total.unpriced ? '—' : formatUsageCost(total.savings)
    ]
  ]
  return (
    <>
      <div className="grid min-w-0 gap-6 @2xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)]">
        <section className="flex min-w-0 flex-col gap-5">
          <div className="space-y-1">
            <p className="break-words text-4xl font-semibold tabular-nums">
              {metric === 'cost' ? money(total) : tokens(count)}
            </p>
            <p className="text-xs text-muted-foreground">
              {metric === 'cost'
                ? t('forkUsage.tokenCount', '{{value}} Tokens', { value: tokens(count) })
                : `${money(total)} · ${t('forkUsage.estimate', 'API estimate')}`}
            </p>
            {total.unpriced > 0 && (
              <p className="text-xs text-muted-foreground">
                {t('forkUsage.exclusion', '{{countLabel}} tokens excluded from estimates', {
                  countLabel: tokens(total.unpriced)
                })}
              </p>
            )}
          </div>
          <ul className="space-y-2.5">
            {providers.map((p) => (
              <li key={p.id} className="flex items-center gap-2 text-sm">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: colors[p.id] }}
                />
                {p.label}
                <span className="ml-auto font-medium tabular-nums">
                  {metric === 'cost' ? money(p.totals) : tokens(processed(p.totals))}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <UsageTrend data={data} />
      </div>
      <section className="space-y-3">
        <h3 className="text-sm font-medium">{t('forkUsage.totals', 'Totals')}</h3>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-4 @xl:grid-cols-5">
          {totals.map(([key, value]) => (
            <div key={key}>
              <dt className="text-xs text-muted-foreground">{key}</dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <Breakdown data={data} />
    </>
  )
}

export function UsageDashboard() {
  const t = useTranslate(),
    locale = useIntlLocale()
  const [range, setRange] = useState<Range>('7d')
  const [metric, setMetric] = useState<Metric>('tokens')
  const [selection, setFilter] = useState<LocalProvider[]>([])
  const { report, loading, failed, refresh } = useLocalReport()
  const filter = useMemo(
    () => selection.filter((id) => report?.buckets.some((b) => b.provider === id)),
    [selection, report]
  )
  useEffect(() => {
    void refresh()
  }, [refresh])
  const data = useMemo(
    () => (report ? buildDashboard(report, range, filter, metric) : null),
    [report, range, filter, metric]
  )
  const all = t('forkUsage.all', 'All providers')
  const refreshText = t('forkUsage.refresh', 'Refresh usage')
  return (
    <div className="@container min-w-0 space-y-6" data-testid="local-usage-dashboard">
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <BarChart3 aria-hidden className="size-3.5 text-muted-foreground" />
          {t('forkUsage.usage', 'Usage')}
        </h3>
        <div className="ml-auto">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="xs" variant="ghost-muted" disabled={!data?.sources.length}>
                {filter.length
                  ? filter.length === 1
                    ? labels[filter[0]]
                    : t('forkUsage.selected', '{{n}} providers', { n: filter.length })
                  : all}
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuCheckboxItem
                checked={!filter.length}
                onCheckedChange={() => setFilter([])}
              >
                {all}
              </DropdownMenuCheckboxItem>
              {data?.sources.map((id) => (
                <DropdownMenuCheckboxItem
                  key={id}
                  checked={filter.includes(id)}
                  onSelect={(e) => e.preventDefault()}
                  onCheckedChange={(checked) =>
                    setFilter(checked ? [...filter, id] : filter.filter((x) => x !== id))
                  }
                >
                  {labels[id]}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segments
            label={t('forkUsage.period', 'Usage period')}
            value={range}
            change={setRange}
            options={[
              ['24h', '24h'],
              ['7d', '7d'],
              ['30d', '30d'],
              ['90d', '90d']
            ]}
          />
          <Segments
            label={t('forkUsage.metric', 'Usage metric')}
            value={metric}
            change={setMetric}
            options={[
              ['tokens', t('forkUsage.tokens', 'Tokens')],
              ['cost', t('forkUsage.cost', 'Cost')]
            ]}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                aria-label={refreshText}
                size="icon-xs"
                variant="ghost"
                disabled={loading}
                onClick={() => void refresh(true)}
              >
                <RefreshCw className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {refreshText}
            </TooltipContent>
          </Tooltip>
        </div>
      </header>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t('forkUsage.failed', 'Local scan failed. Refresh to retry.')}
        </p>
      )}
      {loading && !report && (
        <p role="status" className="py-16 text-center text-sm text-muted-foreground">
          {t('forkUsage.loading', 'Scanning local agent logs…')}
        </p>
      )}
      {report && data && (
        <>
          <Summary data={data} />
          <footer className="text-xs text-muted-foreground">
            {t('forkUsage.scanned', '{{files}} local files · {{time}}', {
              files: report.files,
              time: new Date(report.readAt).toLocaleString(locale)
            })}
            {!!(report.failed || report.malformed) && (
              <p>
                {t(
                  'forkUsage.partial',
                  'Incomplete scan · {{files}} unreadable files · {{records}} skipped records',
                  { files: report.failed, records: report.malformed }
                )}
              </p>
            )}
          </footer>
        </>
      )}
    </div>
  )
}
