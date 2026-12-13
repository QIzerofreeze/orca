import { defineFixture } from '@/component-fixtures/component-fixture'
import { StatsPane } from '../StatsPane'
import { type LocalReport, localProviders } from '../../../../../shared/diagnostics/local-usage'

const readAt = new Date(2026, 11, 12, 18).getTime()
const report: LocalReport = {
  readAt,
  files: 124,
  failed: 0,
  malformed: 0,
  buckets: Array.from({ length: 30 * 24 }, (_, i) => {
    const p = i % 3
    const input = Math.round(
      (1 + Math.cos(i * 0.2)) * [86000, 52000, 26000][p] * (1 + Math.sin(i * 0.055 + p))
    )
    return {
      provider: localProviders[p],
      model: ['gpt-5.5', 'claude-opus-4-6', 'gemini-3.1-pro'][p],
      hour: readAt - i * 3600000,
      input,
      read: input * 4,
      write: 0,
      output: input,
      priced: 6 * input,
      unpriced: 0,
      cost: input / 50000,
      savings: input / 80000
    }
  })
}
function setup() {
  window.api.stats.getCachedLocalUsage = async () => null
  window.api.stats.scanLocalUsage = async () => report
}
export const desktop = defineFixture({ width: 720, setup, render: () => <StatsPane /> })
export const narrow = defineFixture({ width: 360, setup, render: () => <StatsPane /> })
