import {
  PROJECTLESS_CHAT_PREFIX,
  isProjectlessChatId
} from '../../../../../shared/agent-session/identity/projectless-chat'
import { revealStructuredSession } from '@/lib/agent-session/open/structured-session-restore'
import { refreshLocalStructuredSessionWorktreeTabs } from '@/runtime/local-structured-session-tabs-sync/inventory-refresh'
import {
  isProjectlessTab,
  revealProjectlessChats
} from '@/components/floating-terminal/workspace/projectless-chat-view'
import {
  findReusableProjectlessBlankSessionId,
  hasProjectlessComposerDraft,
  isProjectlessChatStarted
} from './projectless-chat-history'
import { toast } from 'sonner'
import { pickTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-selection'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { translate } from '@/i18n/i18n'
import {
  readChatProgram,
  resolveChatProgramContext
} from '@/lib/agent-session/launch/inventory/host-chat-program'
import { launchAgentInNewTabWithOutcome } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab'
import { captureAgentTabLaunchContext } from '@/lib/agent-session/launch/pane/agent-tab-launch-context'
import { readRuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { chatProviderAgents } from '@/runtime/native-chat/agent-catalogs/chat-provider-agents'
import { useAppStore } from '@/store/index'

export async function reopenProjectlessChat(sessionId: string): Promise<void> {
  const worktreeId = FLOATING_TERMINAL_WORKTREE_ID
  if (!isProjectlessChatId(sessionId)) {
    return
  }
  const result = await revealStructuredSession({ worktreeId, sessionId, target: { kind: 'local' } })
  if (
    typeof result !== 'object' ||
    !('worktreeId' in result) ||
    result.worktreeId !== worktreeId ||
    result.sessionId !== sessionId
  ) {
    throw new Error('Could not reopen saved chat')
  }
  await refreshLocalStructuredSessionWorktreeTabs(worktreeId, { reacceptCurrentVersion: true })
  if (
    !useAppStore
      .getState()
      .unifiedTabsByWorktree[worktreeId]?.some((tab) => tab.entityId === sessionId)
  ) {
    throw new Error('Could not restore saved tab')
  }
  revealProjectlessChats(sessionId)
}

let pendingStart: Promise<void> | null = null

async function openOrStartProjectlessChat(): Promise<void> {
  const worktreeId = FLOATING_TERMINAL_WORKTREE_ID
  const existingDraft = useAppStore
    .getState()
    .unifiedTabsByWorktree[worktreeId]?.filter(
      (tab) => isProjectlessTab(tab) && !isProjectlessChatStarted(tab.entityId)
    )
    .sort((left, right) => {
      const leftDraft = hasProjectlessComposerDraft(left.entityId)
      const rightDraft = hasProjectlessComposerDraft(right.entityId)
      if (leftDraft !== rightDraft) {
        return leftDraft ? -1 : 1
      }
      return (right.lastFocusedAt ?? right.createdAt) - (left.lastFocusedAt ?? left.createdAt)
    })[0]
  if (existingDraft) {
    revealProjectlessChats(existingDraft.entityId)
    return
  }
  const reusableBlankId = findReusableProjectlessBlankSessionId()
  if (reusableBlankId) {
    try {
      await reopenProjectlessChat(reusableBlankId)
      return
    } catch {
      // Fall back to creating a fresh blank session if the host pruned or declined the saved blank.
    }
  }
  const detected = await useAppStore.getState().ensureNativeDetectedAgents()
  const state = useAppStore.getState()
  const settings = state.settings
  if (!settings) {
    return
  }
  const statuses = readRuntimeStatuses()
  const context = resolveChatProgramContext(state, { kind: 'floating', worktreeId })
  const available = chatProviderAgents(LOCAL_EXECUTION_HOST_ID, statuses).filter((id) => {
    const program = readChatProgram(statuses, id, context, detected)
    return program === 'available' || (program !== 'missing' && detected.includes(id))
  })
  const preferred = settings.defaultTuiAgent
  const agent = pickTuiAgent(
    preferred === 'blank' ? null : preferred,
    available,
    settings.disabledTuiAgents
  )
  if (!agent) {
    toast.error(
      translate('projectlessChat.noAgent', 'Enable a local chat agent in Settings → Agents first.')
    )
    return
  }

  const result = launchAgentInNewTabWithOutcome({
    ...captureAgentTabLaunchContext(worktreeId),
    requestId: PROJECTLESS_CHAT_PREFIX + createNonSecureContextUuid(),
    agent,
    worktreeId,
    requestedSurface: 'chat',
    workspaceExecutionHostId: LOCAL_EXECUTION_HOST_ID,
    selectedExecutionHostId: LOCAL_EXECUTION_HOST_ID,
    activate: false,
    onStructuredHostDeclined: () => ({
      opened: false,
      refusal: translate('projectlessChat.declined', 'This agent could not open a local chat.')
    })
  })
  if (result && !('refused' in result)) {
    const settled = await result.structuredSettlement
    if (settled?.kind === 'structured' || settled?.kind === 'visibility-unknown') {
      revealProjectlessChats(settled.sessionId)
    }
  }
}

export function startProjectlessChat(): Promise<void> {
  if (pendingStart) {
    return pendingStart
  }
  const run = openOrStartProjectlessChat().finally(() => {
    if (pendingStart === run) {
      pendingStart = null
    }
  })
  pendingStart = run
  return run
}
