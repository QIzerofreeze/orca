import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store/index'
import { selectProjectlessChatView } from '@/components/floating-terminal/workspace/projectless-chat-view'
import { useActiveRepo } from '@/store/repos/use-repository-catalog'
import {
  useActiveWorktree,
  useActiveWorktreeId
} from '@/store/workspaces/selection/use-selected-worktree'
import {
  selectAiVaultPanelWorkspace,
  type AiVaultPanelWorkspace,
  type AiVaultPanelWorkspaceRows
} from './ai-vault-panel-workspace'

const NO_ROWS: AiVaultPanelWorkspaceRows = { worktree: null, repo: null }

export function useAiVaultPanelWorkspace(
  workspace: AiVaultPanelWorkspace | undefined
): AiVaultPanelWorkspaceRows & { workspaceId: string | null } {
  const isProjectless = useAppStore(selectProjectlessChatView)
  const activeWorktreeId = useActiveWorktreeId()
  const activeWorktree = useActiveWorktree()
  const activeRepo = useActiveRepo()
  const bound = useAppStore(
    useShallow((state) => (workspace ? selectAiVaultPanelWorkspace(state, workspace) : NO_ROWS))
  )
  if (workspace) {
    return { workspaceId: workspace.worktreeId, ...bound }
  }
  if (isProjectless) {
    return { workspaceId: null, ...NO_ROWS }
  }
  return { workspaceId: activeWorktreeId, worktree: activeWorktree, repo: activeRepo }
}
