import { useIntlLocale } from '@/i18n/use-translate'
import { estimateUsage } from '../../../../../shared/diagnostics/usage-pricing'
import type { TurnModelTokenUsage } from '../../../../../shared/agent-session/journal/turn-token-usage'
import type { NativeChatTurnUsage } from '../../../../../shared/native-chat/transcript/turns/native-chat-turn-status'

function estimateSliceCost(
  slice: TurnModelTokenUsage,
  fallbackModel?: string,
  provider?: string,
  speed?: string
): number | undefined {
  const name = slice.model ?? fallbackModel
  if (!name) {
    return undefined
  }
  const { totalTokens, outputTokens, cachedTokens = 0, cacheWriteTokens = 0 } = slice
  const input = totalTokens - outputTokens - cachedTokens - cacheWriteTokens
  if (input < 0) {
    return undefined
  }
  return estimateUsage({
    model: name,
    provider,
    input,
    read: cachedTokens,
    write: cacheWriteTokens,
    hourWrite: slice.hourWriteTokens,
    output: outputTokens,
    calls: slice.calls,
    speed
  })?.cost
}

export function estimateTurnCost({ turnTokens, model }: NativeChatTurnUsage, agentName?: string) {
  if (!turnTokens) {
    return undefined
  }
  const provider = agentName?.toLowerCase()
  const fallbackModel = turnTokens.model ?? model
  if (turnTokens.models && turnTokens.models.length > 0) {
    let total = 0
    for (const slice of turnTokens.models) {
      const part = estimateSliceCost(slice, fallbackModel, provider, turnTokens.speed)
      if (part === undefined) {
        return undefined
      }
      total += part
    }
    return total
  }
  return estimateSliceCost(turnTokens, model, provider, turnTokens.speed)
}

export function TurnCost({
  status,
  agentName
}: {
  status: NativeChatTurnUsage
  agentName?: string
}) {
  const locale = useIntlLocale()
  const amount = estimateTurnCost(status, agentName)
  if (amount === undefined) {
    return '—'
  }
  const minimum = 0.000001
  const small = amount > 0 && amount < minimum
  const price = (small ? minimum : amount).toLocaleString(locale, {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: amount < 0.01 ? 6 : 4
  })
  return (small ? '< ' : '≈ ') + price
}
