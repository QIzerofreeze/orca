export const localProviders = [
  'codex',
  'claude',
  'antigravity',
  'opencode',
  'muse',
  'grok'
] as const
export type LocalProvider = (typeof localProviders)[number]
export type TokenCounts = { input: number; read: number; write: number; output: number }
export type Totals = TokenCounts & {
  cost: number
  savings: number
  unpriced: number
  priced: number
}
export type UsageBucket = Totals & { hour: number; provider: LocalProvider; model: string }
export type LocalReport = {
  readAt: number
  files: number
  failed: number
  malformed: number
  buckets: UsageBucket[]
}
export function emptyTotals(): Totals {
  return { input: 0, read: 0, write: 0, output: 0, cost: 0, savings: 0, unpriced: 0, priced: 0 }
}
export function processed(t: TokenCounts) {
  return t.input + t.read + t.write + t.output
}
export function addTotals(t: Totals, v: Totals) {
  t.input += v.input
  t.read += v.read
  t.write += v.write
  t.output += v.output
  t.cost += v.cost
  t.savings += v.savings
  t.unpriced += v.unpriced
  t.priced += v.priced
}
