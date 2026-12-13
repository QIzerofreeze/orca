import { TabGroupSplitNodeTree } from '@/components/tab-group/TabGroupSplitNodeTree'
import { WorkspaceTabDragLayer } from '@/components/tab-group/WorkspaceTabDragLayer'
import { WorkspacePaneOverlayLayers } from '@/components/terminal/workbench/WorkspacePaneOverlayLayers'
import { FLOATING_TERMINAL_WORKTREE_ID as worktreeId } from '../../../../shared/workspace/identity/floating-workspace-id'
import { useFloatingTerminalPanelController } from './use-floating-terminal-panel-controller'
import { leaveProjectlessChats } from './workspace/projectless-chat-view'

const noPortals: [] = []

// Use the scratch workspace's existing session owners, but lay its tab tree out in the main column.
export default function ProjectlessChatWorkbench() {
  const {
    surface,
    setPanelNode,
    reportFloatingFocusFromTarget,
    handleShortcutSurfaceKeyDown,
    cwd
  } = useFloatingTerminalPanelController({
    open: true,
    inline: true,
    onOpenChange: leaveProjectlessChats
  })
  if (surface.kind !== 'workspace') {
    return null
  }
  return (
    <div
      ref={setPanelNode}
      data-projectless-chat-workbench=""
      data-terminal-workbench-container=""
      className="relative flex min-h-0 min-w-0 flex-1 bg-app-canvas outline-none"
      tabIndex={-1}
      onFocusCapture={(event) => reportFloatingFocusFromTarget(event.target)}
      onBlurCapture={(event) => reportFloatingFocusFromTarget(event.relatedTarget)}
      onKeyDownCapture={handleShortcutSurfaceKeyDown}
    >
      <WorkspaceTabDragLayer worktreeId={worktreeId} enabled>
        {({ isTabDragActive, hoveredTabInsertion, setDragRootNode }) => (
          <div
            ref={setDragRootNode}
            className="relative flex min-w-0 min-h-0 flex-1 overflow-hidden"
          >
            <TabGroupSplitNodeTree
              layout={surface.layout}
              worktreeId={worktreeId}
              focusedGroupId={surface.focusedGroupId}
              isWorktreeActive
              isTabDragActive={isTabDragActive}
              hoveredTabInsertion={hoveredTabInsertion}
              markdownAnnotationsEnabled={false}
            />
            <WorkspacePaneOverlayLayers
              worktreeId={worktreeId}
              worktreePath={cwd ?? ''}
              isVisible
              shouldMeasureHiddenWorktree={false}
              shouldColdParkTerminalPanes={false}
              isForceParked={false}
              activityTerminalPortals={noPortals}
              backgroundMountTabIds={null}
              activationDeferredMountTabIds={null}
              mountRetainedBrowserOverlay
              mountEmulatorOverlay
              ownsNativeChatToggleShortcut={false}
            />
          </div>
        )}
      </WorkspaceTabDragLayer>
    </div>
  )
}
