import {
  emptyTotals,
  processed,
  type LocalProvider,
  type TokenCounts,
  type UsageBucket
} from '../../../shared/diagnostics/local-usage'
import { estimateUsage } from '../../../shared/diagnostics/usage-pricing'

export type Entry = TokenCounts & {
  provider: LocalProvider
  model: string
  time: number
  key: string
  hourWrite?: number
  reported?: number
  speed?: string
  calls?: number
}

export class Ledger {
  private readonly entries = new Map<string, Entry>()
  malformed = 0
  add(e: Entry) {
    if (
      !Number.isFinite(e.time) ||
      !e.model ||
      e.model.length > 180 ||
      !Number.isSafeInteger(processed(e)) ||
      Math.min(e.input, e.output, e.read, e.write) < 0
    ) {
      this.malformed++
      return
    }
    if (!processed(e)) {
      return
    }
    const id = `${e.provider}:${e.key}`
    const prev = this.entries.get(id)
    if (!prev) {
      this.entries.set(id, e)
      return
    }
    for (const k of ['input', 'output', 'write', 'read'] as const) {
      prev[k] = Math.max(prev[k], e[k])
    }
    prev.hourWrite = Math.max(prev.hourWrite ?? 0, e.hourWrite ?? 0)
    if (e.reported !== undefined) {
      prev.reported = Math.max(e.reported, prev.reported ?? 0)
    }
  }
  records(): Entry[] {
    return [...this.entries.values()]
  }
  buckets(): UsageBucket[] {
    const result = new Map<string, UsageBucket>()
    for (const e of this.entries.values()) {
      const { model, provider } = e
      const hour = new Date(e.time).setMinutes(0, 0, 0)
      const id = JSON.stringify([hour, provider, model])
      const row = result.get(id) ?? { ...emptyTotals(), hour, provider, model }
      for (const k of ['input', 'output', 'write', 'read'] as const) {
        row[k] += e[k]
      }
      const estimate = estimateUsage(e)
      const cost = e.reported ?? estimate?.cost
      if (cost === undefined) {
        row.unpriced += processed(e)
      } else {
        row.cost += cost
        row.priced += processed(e)
      }
      row.savings += estimate?.savings ?? 0
      result.set(id, row)
    }
    return [...result.values()]
  }
}
