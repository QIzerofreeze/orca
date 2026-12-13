import { contextTokensFromUsage } from '../../../../shared/agent-session/conversation-context/agent-session-context-usage'
import type { SubagentTurnUsageSlice } from '../../../../shared/agent-session/journal/turn-token-usage'
import { taskUsageTotalTokens } from '../../background-tasks/claude-background-task-frames'
import { claudeTokenUsage } from '../../context-usage/claude-context-usage'
import { claudeRecord, claudeText } from '../journal/claude-structured-item-translation'
import { isRootClaudeFrame } from './claude-turn-opening'

type DedupedCall = {
  parentId: string
  model?: string
  inputTokens: number
  outputTokens: number
  cacheReadInputTokens: number
  cacheCreationInputTokens: number
  hourWriteTokens: number
}

function readHourWriteTokens(rawUsage: unknown, writeTokens: number): number {
  if (writeTokens <= 0) {
    return 0
  }
  const usage = claudeRecord(rawUsage)
  const creation = claudeRecord(usage?.cache_creation)
  const hour = creation?.ephemeral_1h_input_tokens
  return typeof hour === 'number' && Number.isSafeInteger(hour) && hour > 0 && hour <= writeTokens
    ? hour
    : 0
}

/** Collects per-turn subagent token spend from forwarded assistant frames (deduped by API message id) with task_notification fallback. */
export class ClaudeSubagentTurnUsage {
  private readonly calls = new Map<string, DedupedCall>()
  private readonly observedParents = new Set<string>()
  private readonly fallbacks = new Map<string, number>()
  private activeTurnId: string | null = null
  private initModel: string | undefined
  private responseModel: string | undefined
  private seq = 0

  get mainModel(): string | undefined {
    return this.responseModel ?? this.initModel
  }

  observe(message: Record<string, unknown>, turnId: string | null): void {
    if (message.type === 'system' && message.subtype === 'init' && isRootClaudeFrame(message)) {
      const model = claudeText(message.model)
      if (model && model.length <= 256) {
        this.initModel = model
        this.responseModel = undefined
      }
    }
    if (turnId !== this.activeTurnId) {
      this.clear()
      this.activeTurnId = turnId
    }
    if (message.type === 'assistant') {
      const response = claudeRecord(message.message)
      const rawModel = claudeText(response?.model)
      const model = rawModel && rawModel.length <= 256 ? rawModel : undefined
      if (isRootClaudeFrame(message)) {
        if (model) {
          this.responseModel = model
        }
        return
      }
      if (!turnId) {
        return
      }
      const parentId = claudeText(message.parent_tool_use_id)
      const usage = claudeTokenUsage(response?.usage)
      if (!parentId || !usage) {
        return
      }
      this.observedParents.add(parentId)
      const msgId = claudeText(response?.id) ?? claudeText(message.uuid) ?? `seq:${++this.seq}`
      const key = `${parentId}\0${msgId}`
      const hourWriteTokens = readHourWriteTokens(response?.usage, usage.cacheCreationInputTokens)
      const prev = this.calls.get(key)
      if (prev) {
        prev.inputTokens = Math.max(prev.inputTokens, usage.inputTokens)
        prev.outputTokens = Math.max(prev.outputTokens, usage.outputTokens)
        prev.cacheReadInputTokens = Math.max(prev.cacheReadInputTokens, usage.cacheReadInputTokens)
        prev.cacheCreationInputTokens = Math.max(
          prev.cacheCreationInputTokens,
          usage.cacheCreationInputTokens
        )
        prev.hourWriteTokens = Math.max(prev.hourWriteTokens, hourWriteTokens)
        if (!prev.model && model) {
          prev.model = model
        }
      } else {
        this.calls.set(key, {
          parentId,
          ...(model ? { model } : {}),
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          cacheReadInputTokens: usage.cacheReadInputTokens,
          cacheCreationInputTokens: usage.cacheCreationInputTokens,
          hourWriteTokens
        })
      }
      return
    }
    if (message.type === 'system' && message.subtype === 'task_notification') {
      if (!turnId) {
        return
      }
      const toolUseId = claudeText(message.tool_use_id)
      const taskId = claudeText(message.task_id)
      const key = toolUseId ?? taskId
      const total = taskUsageTotalTokens(message)
      if (!key || !total || total <= 0) {
        return
      }
      if ((toolUseId && this.observedParents.has(toolUseId)) || this.observedParents.has(key)) {
        return
      }
      this.fallbacks.set(key, Math.max(this.fallbacks.get(key) ?? 0, total))
    }
  }

  snapshot(turnId: string | null): SubagentTurnUsageSlice[] {
    if (!turnId || turnId !== this.activeTurnId) {
      return []
    }
    const grouped = new Map<string, SubagentTurnUsageSlice>()
    for (const call of this.calls.values()) {
      const totalTokens = contextTokensFromUsage(call) + call.outputTokens
      if (totalTokens <= 0) {
        continue
      }
      const key = `${call.parentId}\0${call.model ?? ''}`
      const existing = grouped.get(key)
      if (existing) {
        existing.totalTokens += totalTokens
        existing.outputTokens += call.outputTokens
        existing.cachedTokens = (existing.cachedTokens ?? 0) + call.cacheReadInputTokens
        existing.cacheWriteTokens = (existing.cacheWriteTokens ?? 0) + call.cacheCreationInputTokens
        existing.hourWriteTokens = (existing.hourWriteTokens ?? 0) + call.hourWriteTokens
        existing.calls = (existing.calls ?? 1) + 1
      } else {
        grouped.set(key, {
          id: call.parentId,
          ...(call.model ? { model: call.model } : {}),
          totalTokens,
          outputTokens: call.outputTokens,
          cachedTokens: call.cacheReadInputTokens,
          ...(call.cacheCreationInputTokens > 0
            ? { cacheWriteTokens: call.cacheCreationInputTokens }
            : {}),
          ...(call.hourWriteTokens > 0 ? { hourWriteTokens: call.hourWriteTokens } : {}),
          calls: 1
        })
      }
    }
    for (const [id, totalTokens] of this.fallbacks) {
      if (!this.observedParents.has(id) && totalTokens > 0) {
        grouped.set(`fallback\0${id}`, { id, totalTokens, outputTokens: 0, calls: 1 })
      }
    }
    return [...grouped.values()]
  }

  clear(): void {
    this.activeTurnId = null
    this.calls.clear()
    this.observedParents.clear()
    this.fallbacks.clear()
  }
}

const subagentUsageByTurn = new WeakMap<object, ClaudeSubagentTurnUsage>()

export function claudeSubagentTurnUsageFor(turn: object): ClaudeSubagentTurnUsage {
  let tracker = subagentUsageByTurn.get(turn)
  if (!tracker) {
    tracker = new ClaudeSubagentTurnUsage()
    subagentUsageByTurn.set(turn, tracker)
  }
  return tracker
}
