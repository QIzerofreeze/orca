import { isProjectlessChatId } from '../../../../shared/agent-session/identity/projectless-chat'
import { isRootAgentJournalItem } from '../../../../shared/agent-session/journal/agent-session-journal-producer'
import { messageWords } from '../../../../shared/agent-session/lifecycle/stopping/agent-session-stopped-history'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { isFloatingWorkspaceId } from '../../../../shared/workspace/identity/floating-workspace-worktree'
import {
  endedChatTurnOpener,
  endedChatTurnRow
} from '../../../external-conversations/external-conversation-turn-opener'
import type { StructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { readTurnEndedItems } from '../../../native-chat/agent-session-wire/structured-agent-session-turn-context'
import { saveProjectlessTurn } from '../../repositories/projectless-chat-directory'

/** The profile journal stays authoritative. Mirror only this sidebar action's local, completed turns. */
export function subscribeProjectlessChatTranscripts(host: StructuredAgentSessionHost): void {
  host.subscribeTurnCompletions({
    id: 'projectless-transcripts',
    includeHeld: true,
    emit(event) {
      if (event.type !== 'completion') {
        return
      }
      const { sessionId, turnId, scope } = event.completion
      if (
        !isProjectlessChatId(sessionId) ||
        scope.executionHostId !== LOCAL_EXECUTION_HOST_ID ||
        !isFloatingWorkspaceId(scope.workspaceId)
      ) {
        return
      }
      void saveTurn(host, sessionId, turnId).catch((error: unknown) => {
        console.warn('[projectless-chat] Could not save the Markdown copy', error)
      })
    }
  })
}

async function saveTurn(
  host: StructuredAgentSessionHost,
  sessionId: string,
  turnId: string
): Promise<void> {
  const directory = host.deps.store.getRecord(sessionId)?.launchDirectory
  if (!directory) {
    return
  }
  const rows = await readTurnEndedItems(await host.journalReads(sessionId), turnId, null)
  const turn = endedChatTurnRow(rows.items, turnId)
  const opener = endedChatTurnOpener(rows, turnId)
  if (
    !turn ||
    !opener ||
    opener.body.kind !== 'message' ||
    opener.body.role !== 'user' ||
    opener.body.from ||
    opener.body.command?.idle
  ) {
    return
  }
  const messages = rows.items.flatMap((item) => {
    if (
      item.itemId === opener.itemId ||
      item.turnScope?.kind !== 'turn' ||
      item.turnScope.turnItemId !== turn.itemId ||
      !isRootAgentJournalItem(item) ||
      item.body.kind !== 'message' ||
      item.body.from ||
      item.body.command?.idle ||
      (item.body.role !== 'user' && item.body.role !== 'assistant')
    ) {
      return []
    }
    const text = messageWords(item.body)
    return text ? [`## ${item.body.role === 'user' ? 'User' : 'Assistant'}\n\n${text}`] : []
  })
  await saveProjectlessTurn(
    directory,
    sessionId,
    turn.sequence,
    `${[`## User\n\n${messageWords(opener.body)}`, ...messages].join('\n\n')}\n`
  )
}
