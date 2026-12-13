import { formatUsageCost } from '../usage-overview-model'
import {
  localProviders,
  emptyTotals,
  processed,
  addTotals,
  type LocalReport,
  type LocalProvider,
  type Totals
} from '../../../../../shared/diagnostics/local-usage'
export type Range = '24h' | '7d' | '30d' | '90d'
export type Metric = 'tokens' | 'cost'
export const labels = {
  codex: 'Codex',
  claude: 'Claude',
  antigravity: 'Antigravity',
  opencode: 'OpenCode',
  muse: 'Muse',
  grok: 'Grok'
}
export const colors = {
  codex: 'var(--chart-2)',
  claude: 'var(--color-orange-500)',
  antigravity: 'var(--color-teal-500)',
  opencode: 'var(--color-violet-500)',
  muse: 'var(--color-pink-500)',
  grok: 'var(--color-amber-500)'
}
export function money(totals: Totals) {
  return !totals.priced && totals.unpriced ? '—' : formatUsageCost(totals.cost)
}

export function amount(t: Totals, metric: Metric) {
  return metric === 'tokens' ? processed(t) : t.cost
}
export function buildDashboard(
  report: LocalReport,
  range: Range,
  filter: LocalProvider[],
  metric: Metric
) {
  const end = new Date(report.readAt)
  const hourly = range === '24h'
  if (hourly) {
    end.setMinutes(0, 0, 0)
  } else {
    end.setHours(0, 0, 0, 0)
  }
  const dates = Array.from({ length: Number.parseInt(range, 10) }, (_, i) => {
    const date = new Date(end)
    if (hourly) {
      date.setTime(date.getTime() - i * 3600000)
    } else {
      date.setDate(date.getDate() - i)
    }
    return { date, totals: emptyTotals(), series: new Map<LocalProvider, Totals>() }
  }).toReversed()
  const timeline = new Map(dates.map((d) => [d.date.getTime(), d]))
  const sums = new Map<LocalProvider, Totals>()
  const models = new Map<string, { label: string; provider: LocalProvider; totals: Totals }>()
  const total = emptyTotals()
  const sources = new Set<LocalProvider>()
  for (const b of report.buckets) {
    sources.add(b.provider)
    if (filter.length && !filter.includes(b.provider)) {
      continue
    }
    const date = timeline.get(hourly ? b.hour : new Date(b.hour).setHours(0, 0, 0, 0))
    if (!date) {
      continue
    }
    addTotals(total, b)
    addTotals(date.totals, b)
    const day = date.series.get(b.provider) ?? emptyTotals()
    addTotals(day, b)
    date.series.set(b.provider, day)
    const sum = sums.get(b.provider) ?? emptyTotals()
    addTotals(sum, b)
    sums.set(b.provider, sum)
    const id = `${b.provider}:${b.model}`
    const model = models.get(id) ?? { label: b.model, provider: b.provider, totals: emptyTotals() }
    addTotals(model.totals, b)
    models.set(id, model)
  }
  const rank = (a: { totals: Totals }, b: { totals: Totals }) =>
    amount(b.totals, metric) - amount(a.totals, metric) || processed(b.totals) - processed(a.totals)
  const providers = localProviders
    .filter((id) => sums.has(id))
    .map((id) => ({ id, label: labels[id], totals: sums.get(id) ?? emptyTotals() }))
    .sort(rank)
  return {
    hourly,
    dates,
    providers,
    total,
    metric,
    models: [...models.values()].sort(rank),
    sources: localProviders.filter((id) => sources.has(id))
  }
}
export type DashboardData = ReturnType<typeof buildDashboard>
