import {
  mergeSubagentTurnUsage,
  turnTokenUsage,
  type SubagentTurnUsageSlice,
  type TurnTokenUsage
} from '../../../../shared/agent-session/journal/turn-token-usage'
import { readRecord } from '../../app-server/codex-item-field-readers'

function counts(value: unknown) {
  const data = readRecord(value)
  return turnTokenUsage(data.totalTokens, data.outputTokens, data.cachedInputTokens)
}

/** The first request belongs to this turn. Subsequent frames use thread deltas so replays cost nothing. */
export class CodexTurnTokenUsage {
  private latestThreadTotal?: number
  private readonly active = new Map<string, { tokens: TurnTokenUsage; thread?: TurnTokenUsage }>()
  private readonly subagentThreadTotals = new Map<string, TurnTokenUsage>()
  private readonly subagents = new Map<string, Map<string, SubagentTurnUsageSlice>>()

  record(key: string, params: unknown): void {
    const usage = readRecord(readRecord(params).tokenUsage)
    const last = counts(usage.last)
    const thread = counts(usage.total)
    const prior = this.active.get(key)
    if (!last || (!prior && thread && thread.totalTokens === this.latestThreadTotal)) {
      return
    }
    let tokens = last
    if (prior?.thread && thread) {
      const totalDelta = thread.totalTokens - prior.thread.totalTokens
      const outputDelta = thread.outputTokens - prior.thread.outputTokens
      if (totalDelta === 0) {
        return
      }
      const cachedDelta =
        thread.cachedTokens !== undefined && prior.thread.cachedTokens !== undefined
          ? thread.cachedTokens - prior.thread.cachedTokens
          : undefined
      const increment = turnTokenUsage(totalDelta, outputDelta, cachedDelta) ?? last
      tokens = {
        calls: (prior.tokens.calls ?? 1) + 1,
        totalTokens: prior.tokens.totalTokens + increment.totalTokens,
        outputTokens: prior.tokens.outputTokens + increment.outputTokens,
        ...(prior.tokens.cachedTokens !== undefined && increment.cachedTokens !== undefined
          ? { cachedTokens: prior.tokens.cachedTokens + increment.cachedTokens }
          : {})
      }
    } else if (prior) {
      // Without cumulative counters, repeated snapshots cannot be distinguished from a new step.
      return
    }
    if (!turnTokenUsage(tokens.totalTokens, tokens.outputTokens)) {
      return
    }
    this.latestThreadTotal = thread?.totalTokens
    this.active.set(key, { tokens, thread })
    if (this.active.size > 64) {
      this.active.delete(this.active.keys().next().value ?? '')
    }
  }

  recordSubagent(
    turnKey: string | null,
    childThreadId: string,
    params: unknown,
    model?: string
  ): void {
    const usage = readRecord(readRecord(params).tokenUsage)
    const last = counts(usage.last)
    const thread = counts(usage.total)
    if (!last && !thread) {
      return
    }
    const prev = this.subagentThreadTotals.get(childThreadId)
    let increment: TurnTokenUsage | undefined
    if (prev && thread) {
      const totalDelta = thread.totalTokens - prev.totalTokens
      if (totalDelta <= 0) {
        return
      }
      const outputDelta = thread.outputTokens - prev.outputTokens
      const cachedDelta =
        thread.cachedTokens !== undefined && prev.cachedTokens !== undefined
          ? thread.cachedTokens - prev.cachedTokens
          : undefined
      increment = turnTokenUsage(totalDelta, outputDelta, cachedDelta) ?? last
    } else if (!prev) {
      increment = last ?? thread
    } else {
      return
    }
    if (thread) {
      this.subagentThreadTotals.delete(childThreadId)
      this.subagentThreadTotals.set(childThreadId, thread)
      if (this.subagentThreadTotals.size > 256) {
        this.subagentThreadTotals.delete(this.subagentThreadTotals.keys().next().value ?? '')
      }
    }
    if (!turnKey || !increment) {
      return
    }
    let byChild = this.subagents.get(turnKey)
    if (!byChild) {
      byChild = new Map()
      this.subagents.set(turnKey, byChild)
      if (this.subagents.size > 64) {
        this.subagents.delete(this.subagents.keys().next().value ?? '')
      }
    }
    const existing = byChild.get(childThreadId)
    if (existing) {
      existing.totalTokens += increment.totalTokens
      existing.outputTokens += increment.outputTokens
      existing.calls = (existing.calls ?? 1) + 1
      existing.cachedTokens =
        existing.cachedTokens !== undefined && increment.cachedTokens !== undefined
          ? existing.cachedTokens + increment.cachedTokens
          : undefined
      if (!existing.model && model) {
        existing.model = model
      }
    } else {
      byChild.set(childThreadId, {
        id: childThreadId,
        totalTokens: increment.totalTokens,
        outputTokens: increment.outputTokens,
        ...(increment.cachedTokens !== undefined ? { cachedTokens: increment.cachedTokens } : {}),
        calls: 1,
        ...(model ? { model } : {})
      })
    }
  }

  get(key: string): TurnTokenUsage | undefined {
    const main = this.active.get(key)?.tokens
    const subs = this.subagents.get(key)
    return subs && subs.size > 0 ? mergeSubagentTurnUsage(main, [...subs.values()]) : main
  }
  forget(key: string): void {
    this.active.delete(key)
    this.subagents.delete(key)
  }
  clear(): void {
    this.latestThreadTotal = undefined
    this.active.clear()
    this.subagents.clear()
    this.subagentThreadTotals.clear()
  }
}
