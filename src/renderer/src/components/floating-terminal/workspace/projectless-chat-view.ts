import { requestNativeChatComposerFocus } from '@/components/native-chat/composer/focus/native-chat-composer-focus-intent'
import { useLayoutEffect } from 'react'
import { isProjectlessChatId } from '../../../../../shared/agent-session/identity/projectless-chat'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { useAppStore } from '@/store/index'
import type { AppState } from '@/store/types'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'

export const PROJECTLESS_SECTION_KEY = 'projectless-chats'

export function isProjectlessTab(tab: Tab): boolean {
  return tab.contentType === 'agent-session' && isProjectlessChatId(tab.entityId)
}

export function hasProjectlessChats(state: AppState): boolean {
  return state.unifiedTabsByWorktree[FLOATING_TERMINAL_WORKTREE_ID]?.some(isProjectlessTab) ?? false
}

export function leaveProjectlessChats(): void {
  useAppStore.setState({ projectlessChatOpen: false })
}

export function selectProjectlessChatView(state: AppState): boolean {
  return (
    state.projectlessChatOpen &&
    state.activeView === 'terminal' &&
    !state.floatingWorkspacePanelOpen &&
    hasProjectlessChats(state)
  )
}

export function useProjectlessChatView(): boolean {
  const open = useAppStore((s) => s.projectlessChatOpen)
  const visible = useAppStore(selectProjectlessChatView)
  useLayoutEffect(() => {
    if (open && !visible) {
      leaveProjectlessChats()
    }
  }, [open, visible])
  return visible
}

export function revealProjectlessChats(sessionId?: string): void {
  const state = useAppStore.getState()
  const worktreeId = FLOATING_TERMINAL_WORKTREE_ID
  const tab = state.unifiedTabsByWorktree[worktreeId]
    ?.filter((tab) => isProjectlessTab(tab) && (!sessionId || tab.entityId === sessionId))
    .sort(
      (left, right) =>
        (right.lastFocusedAt ?? right.createdAt) - (left.lastFocusedAt ?? left.createdAt)
    )[0]
  if (!tab) {
    return
  }
  if (state.collapsedGroups.has(PROJECTLESS_SECTION_KEY)) {
    state.toggleCollapsedGroup(PROJECTLESS_SECTION_KEY)
  }
  useAppStore.setState({
    projectlessChatOpen: true,
    activeView: 'terminal',
    floatingWorkspacePanelOpen: false
  })
  state.activateTab(tab.id, { worktreeId })
  requestNativeChatComposerFocus(tab.id)
}
