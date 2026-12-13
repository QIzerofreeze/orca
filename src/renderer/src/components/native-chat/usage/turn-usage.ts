import type { NativeChatTurnStatus } from '../../../../../shared/native-chat/transcript/turns/native-chat-turn-status'

// For providers without accounting, estimate visible text only. Wide characters cost more than Latin prose.
function estimateOutput(text: string): number {
  let quarters = 0
  for (const character of text) {
    quarters += character.charCodeAt(0) <= 127 ? 1 : 4
  }
  return Math.ceil(quarters / 4)
}

export function responseUsage(status: NativeChatTurnStatus, words: string) {
  const elapsedMs = status.elapsedMs ?? (status.workedSeconds ?? 0) * 1000
  const output = status.turnTokens?.outputTokens ?? estimateOutput(words)
  const total = status.turnTokens?.totalTokens ?? output
  if (total <= 0) {
    return null
  }
  const speed = elapsedMs > 0 && output > 0 ? (output * 1000) / elapsedMs : null
  return { total, output, speed, estimated: !status.turnTokens }
}
