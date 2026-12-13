import type { NativeChatTurnStatus } from '../../../../../../shared/native-chat/transcript/turns/native-chat-turn-status'
// The latest response draws its actions in a 20px row right under its words, whatever follows it.
// Where a pointer hovers, earlier ones show theirs over the gap below, taking no height; on touch
// every response keeps the row.

import {
  type NativeChatRowTypography,
  nativeChatRowContentMetrics,
  nativeChatRowHeightWithControls
} from '../../viewport/virtualization/native-chat-row-height-estimate'
import type {
  NativeChatMessageSlot,
  NativeChatTranscriptSlot
} from './native-chat-transcript-slots'

/** Whether the row draws response controls, as far as its estimate can tell without its words. */
function slotHoldsControls(
  slot: NativeChatMessageSlot,
  typography: NativeChatRowTypography | undefined
): boolean {
  if (slot.receipt !== undefined || slot.activeTurnIsWorking) {
    return false
  }
  // Outside a turn every worded response holds its own, unless the agent's next step follows.
  return (
    slot.endsResponse ??
    (slot.continuesTurn !== true &&
      nativeChatRowContentMetrics(slot.message, typography).textLines > 0)
  )
}

/** Charge the action row to the estimate of each agent row that holds it. Runs after
 *  `endsResponse` and `continuesTurn` are known. */
export function chargeNativeChatResponseControls(
  drawn: readonly NativeChatTranscriptSlot[],
  completed: Readonly<Record<string, NativeChatTurnStatus>>,
  typography?: NativeChatRowTypography
): void {
  for (const slot of drawn) {
    if (
      slot.kind === 'message' &&
      slot.endsResponse &&
      slot.turnKey &&
      !slot.activeTurnIsWorking &&
      !slot.receipt
    ) {
      const status = completed[slot.turnKey]
      if (
        status &&
        status.workedSeconds !== null &&
        (status.turnTokens || nativeChatRowContentMetrics(slot.message, typography).textLines > 0)
      ) {
        slot.responseUsage = status
        slot.estimatedHeight += 16 * (typography?.spacingScale ?? 1)
      }
    }
    if (
      slot.kind === 'message' &&
      slot.drawsMessage &&
      slot.message.role === 'assistant' &&
      (slot.responseUsage || slot.latestResponse === true || typography?.noHover === true) &&
      slotHoldsControls(slot, typography)
    ) {
      slot.estimatedHeight = nativeChatRowHeightWithControls(slot.estimatedHeight, typography)
    }
  }
}
