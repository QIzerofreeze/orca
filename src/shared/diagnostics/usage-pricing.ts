import type { TokenCounts } from './local-usage'
import priceList from './prices.json'

type PricedUsage = TokenCounts & {
  provider?: string
  model: string
  hourWrite?: number
  speed?: string
  calls?: number
}
type Rate = TokenCounts & { threshold: number; speed: string; hour: number }
// LiteLLM model_prices_and_context_window.json, offline USD/token snapshot. Never send local model names for pricing.
const prices: Record<string, Rate[]> = priceList
function antigravityRateModel(name: string): string {
  if (/^gemini-3-flash-(?:agent(?:-[ab])?|[ab])$/.test(name)) {
    return 'gemini-3.5-flash'
  }
  if (name === 'gemini-3.7-flash-safety-le') {
    return 'gemini-3.7-flash'
  }
  if (name === 'gemini-pro-orchestrator-neon') {
    return 'gemini-4-neon'
  }
  if (name === 'gemini-pro-orchestrator-argon' || name === 'gemini-pro-orchestrator-g1-pro') {
    return 'gemini-4-argon'
  }
  if (name === 'gemini-pro-orchestrator') {
    return 'gemini-4-carbon'
  }
  const base = name.replace(
    /(?:[-:](?:none|minimal|extra-low|low|medium|high|xhigh|max|tiered|control|thinking|agent|orchestrator|trial|n|r))+$/,
    ''
  )
  if (base.startsWith('claude-')) {
    return base
      .replace(/^claude-(\d+(?:\.\d+)?)-(sonnet|opus|haiku)/, 'claude-$2-$1')
      .replaceAll('.', '-')
  }
  return base === 'gemini-3-flash' ? 'gemini-3-flash-preview' : base
}

function lookup(e: PricedUsage) {
  const name = e.model.trim().toLowerCase().split('/').pop()?.split('[')[0] ?? ''
  const base =
    e.provider === 'antigravity'
      ? antigravityRateModel(name)
      : name.replace(
          /-(extra-low|low|medium|high|tiered|control|thinking|agent|orchestrator|trial|n|r)$/,
          ''
        )
  const alias = base === 'gemini-3.1-pro' ? 'gemini-3.1-pro-preview' : base
  const rates = [name, alias, base.replace(/-\d{8}$/, '')].find((k) => Object.hasOwn(prices, k))
  if (!rates) {
    return
  }
  const prompt = (e.input + e.read + e.write) / Math.max(1, e.calls ?? 1)
  const matches = prices[rates]
    .filter((r) => !r.threshold || prompt > r.threshold)
    .sort((a, b) => b.threshold - a.threshold)
  return matches.find((r) => r.speed === e.speed) ?? matches.find((r) => r.speed === 'standard')
}

export function estimateUsage(e: PricedUsage) {
  const rate = lookup(e)
  if (!rate) {
    return undefined
  }
  const longWrite = Math.min(e.hourWrite ?? 0, e.write)
  const cost =
    e.input * rate.input +
    e.output * rate.output +
    e.read * rate.read +
    (e.write - longWrite) * rate.write +
    longWrite * rate.hour
  return { cost, savings: e.read * (rate.input - rate.read) }
}
