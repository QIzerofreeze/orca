import { claudeTokenUsage } from '../../context-usage/claude-context-usage'
import { contextTokensFromUsage } from '../../../../shared/agent-session/conversation-context/agent-session-context-usage'
import {
  mergeSubagentTurnUsage,
  turnTokenUsage,
  type SubagentTurnUsageSlice,
  type TurnTokenUsage
} from '../../../../shared/agent-session/journal/turn-token-usage'
import type { AgentJournalItemIdentity } from '../../../../shared/agent-session/journal/agent-session-journal-identity'
import type { AgentJournalTurnItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentJournalTurnOutcome } from '../../../../shared/agent-status/lifecycle/agent-turn-outcome'
import { agentJournalItemKey } from '../../../../shared/agent-session/journal/agent-session-journal-item-key'
import { agentJournalTurnBody } from '../../../../shared/agent-session/lifecycle/records/agent-session-turn-record'
import type { StructuredAgentSessionAppendOptions } from '../../../native-chat/agent-session-wire/journal-ingress/structured-agent-session-event-sink'
import { claudeResultOutcome } from './claude-result-outcome'
import type { ClaudeCommandTurn } from './claude-command-turn'

export type ClaudeCurrentTurn = {
  sessionId: string
  turnId: string
  startedAt: number
  /** Host submission time; absent when the provider resumes without an Orca send. */
  requestedAt?: number
  /** Anchor to the user echo, an unechoed started submission, or the provider-resumed lifecycle row. */
  userItemId: string
  /** Root turn whose background task notification opened this turn, when idle. */
  originTurnItemId?: string
  command?: ClaudeCommandTurn
}

export function claudeCurrentTurnIdentity(turn: ClaudeCurrentTurn): AgentJournalItemIdentity {
  return turn.command?.identity ?? claudeTurnLifecycleIdentity(turn.sessionId, turn.turnId)
}

export type ClaudeTurnEnd = {
  turnTokens?: TurnTokenUsage
  state: 'completed' | 'interrupted'
  completedAt: number
  /** Provider verdict or superseded; child exit leaves an unknown outcome. */
  outcome?: AgentJournalTurnOutcome
  /** SDK-measured duration, available only on result frames. */
  durationMs?: number
}

/** Failed results complete normally; cancellation or a deferred Stop verdict interrupts the turn. */
export function claudeTurnEndForResult(
  message: Record<string, unknown>,
  completedAt: number,
  leftToStop = false,
  subagents: readonly SubagentTurnUsageSlice[] = [],
  fallbackModel?: string
): ClaudeTurnEnd {
  const outcome = claudeResultOutcome(message, leftToStop)
  const durationMs = message.duration_ms
  const usage = claudeTokenUsage(message.usage)
  const models =
    message.modelUsage && typeof message.modelUsage === 'object'
      ? Object.keys(message.modelUsage)
      : []
  const mainModel = models.length === 1 ? models[0] : (message.model ?? fallbackModel)
  const mainTokens =
    usage &&
    turnTokenUsage(
      contextTokensFromUsage(usage) + usage.outputTokens,
      usage.outputTokens,
      usage.cacheReadInputTokens,
      mainModel
    )
  if (mainTokens && usage) {
    const write = usage.cacheCreationInputTokens
    if (Number.isSafeInteger(write) && write > 0) {
      mainTokens.cacheWriteTokens = write
      const raw = message.usage
      const creation =
        raw && typeof raw === 'object' && 'cache_creation' in raw ? raw.cache_creation : null
      const hour =
        creation && typeof creation === 'object' && 'ephemeral_1h_input_tokens' in creation
          ? creation.ephemeral_1h_input_tokens
          : null
      if (typeof hour === 'number' && Number.isSafeInteger(hour) && hour > 0 && hour <= write) {
        mainTokens.hourWriteTokens = hour
      }
    }
    const calls = message.num_turns
    if (typeof calls === 'number' && Number.isSafeInteger(calls) && calls > 1) {
      mainTokens.calls = calls
    }
  }
  const turnTokens = mergeSubagentTurnUsage(
    mainTokens ?? undefined,
    subagents,
    typeof mainModel === 'string' ? mainModel : fallbackModel
  )
  return {
    state: outcome === undefined || outcome === 'cancellation' ? 'interrupted' : 'completed',
    completedAt,
    ...(turnTokens ? { turnTokens } : {}),
    ...(outcome !== undefined ? { outcome } : {}),
    ...(typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs >= 0
      ? { durationMs }
      : {})
  }
}

export function claudeTurnLifecycleIdentity(
  sessionId: string,
  turnId: string
): AgentJournalItemIdentity {
  return {
    provider: 'legacy',
    agent: 'claude',
    sessionId,
    recordId: `turn-lifecycle:${turnId}`
  }
}

/** Anchor provider-resumed timing separately from preceding prompts on older clients. */
export function claudeProviderResumedTurnTimingAnchor(sessionId: string, turnId: string): string {
  return agentJournalItemKey(claudeTurnLifecycleIdentity(sessionId, turnId))
}

/** Revise lifecycle rows instead of tombstoning them so host-clock endpoints survive. */
export function claudeTurnLifecycleItem(
  turn: ClaudeCurrentTurn,
  end?: ClaudeTurnEnd
): {
  identity: AgentJournalItemIdentity
  body: AgentJournalTurnItem
  options: StructuredAgentSessionAppendOptions
  publishCoalescingKey: string
} {
  const { sessionId, turnId, startedAt, requestedAt, userItemId, originTurnItemId } = turn
  const requested = requestedAt === undefined ? {} : { requestedAt }
  const origin = originTurnItemId ? { originTurnItemId } : {}
  return {
    identity: claudeCurrentTurnIdentity(turn),
    body: agentJournalTurnBody(
      end
        ? {
            turnId,
            state: end.state,
            ...(end.outcome === undefined ? {} : { outcome: end.outcome }),
            startedAt,
            ...requested,
            completedAt: end.completedAt,
            ...(end.turnTokens ? { turnTokens: end.turnTokens } : {}),
            userItemId,
            ...origin,
            ...(end.durationMs === undefined ? {} : { durationMs: end.durationMs })
          }
        : { turnId, state: 'running', startedAt, ...requested, userItemId, ...origin }
    ),
    // Use the turn start timestamp so append latency does not inflate timing.
    options: end ? {} : { observedAt: startedAt },
    publishCoalescingKey: end ? 'publish' : `turn-start:${sessionId}:${turnId}`
  }
}
