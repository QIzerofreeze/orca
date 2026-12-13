import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Archive, ArchiveRestore, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { FilterToggleRow } from '@/components/sidebar/worktree-list/controls/FilterToggleRow'
import { SidebarOptionsPopover } from '@/components/sidebar/worktree-list/controls/SidebarOptionsPopover'
import { SectionHeading } from '@/components/sidebar/worktree-list/controls/workspace-options-menu-items'
import { SIDEBAR_HEADER_REVEAL_ON_HOVER_CLASS } from '../sidebar-header-reveal'
import { useDeleteOrcaChat } from '@/lib/agent-session/chat-deletion/orca-chat-delete'
import { admitStructuredAgentSession } from '@/lib/agent-session/structured-agent-session-busy'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { resolveFloatingWorkspaceSurfaceModel } from '@/components/floating-terminal/workspace/floating-workspace-surface-model'
import {
  PROJECTLESS_SECTION_KEY,
  revealProjectlessChats
} from '@/components/floating-terminal/workspace/projectless-chat-view'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { cn } from '@/lib/class-names'
import { useNow } from '@/lib/window-activity/use-now'
import { useStructuredChatTabNaming } from '@/runtime/native-chat/naming/structured-conversation-name'
import { useAppStore } from '@/store/index'
import { appStoreActions } from '@/store/actions'
import { useLiveTabLabel } from '@/store/keyed-subscriptions/use-keyed-store-hooks'
import { defaultAgentChatLabel } from '../../../../../shared/agent-session/conversation-naming/agent-session-chat-label'
import { stripLeadingAgentTitleDecoration } from '../../../../../shared/agent-status/title/agent-title-decoration'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { FLOATING_TERMINAL_WORKTREE_ID as worktreeId } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { SidebarSectionHeader } from '../SidebarSectionHeader'
import { ProjectlessChatButton } from './ProjectlessChatButton'
import { ProjectlessLoadMore } from './ProjectlessLoadMore'
import { useProjectlessHistory, type ProjectlessChat } from './projectless-chat-history'

async function reopenSavedProjectlessChat(
  sessionId: string,
  setBusy: (value: boolean) => void,
  errorMessage: string
): Promise<boolean> {
  setBusy(true)
  try {
    const actions = await import('./projectless-chat')
    await actions.reopenProjectlessChat(sessionId)
    return true
  } catch {
    toast.error(errorMessage)
    return false
  } finally {
    setBusy(false)
  }
}

function ChatRow({
  chat,
  current,
  archived,
  now,
  setArchived
}: {
  chat: ProjectlessChat
  current: boolean
  archived: boolean
  now: number
  setArchived: (id: string, value: boolean) => boolean
}) {
  const { tab, sessionId, agent } = chat
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const deleteChat = useDeleteOrcaChat()
  const [busy, setBusy] = useState(false)
  const row = useRef<HTMLButtonElement>(null)
  const naming = useStructuredChatTabNaming(tab)
  const label = useLiveTabLabel(tab?.id, tab?.label ?? '')
  const custom = naming.userNamed && naming.name ? null : tab?.customLabel
  const title =
    custom ||
    stripLeadingAgentTitleDecoration(
      naming.name || chat.name || label || defaultAgentChatLabel(agent)
    )
  useLayoutEffect(() => {
    if (current) {
      row.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [current])
  async function open() {
    if (tab) {
      revealProjectlessChats(sessionId)
    } else {
      const reopened = await reopenSavedProjectlessChat(
        sessionId,
        setBusy,
        t('projectlessChat.reopenFailed', 'Could not reopen this chat. Try again.')
      )
      if (!reopened) {
        return
      }
    }
    if (archived) {
      setArchived(sessionId, false)
    }
  }

  async function archive() {
    if (!tab || archived) {
      setArchived(sessionId, !archived)
      return
    }
    await admitStructuredAgentSession(worktreeId, tab, 'close', (running, attempt) => {
      if (running || attempt.busy()) {
        toast.info(
          t('projectlessChat.busy', 'Wait for the agent to finish or stop it before archiving.')
        )
        return
      }
      if (
        attempt.current() &&
        setArchived(sessionId, true) &&
        !useAppStore.getState().closeUnifiedTab(tab.id)
      ) {
        setArchived(sessionId, false)
      }
    })
  }

  async function remove() {
    const deleted = await deleteChat({
      hostId: LOCAL_EXECUTION_HOST_ID,
      sessionId,
      requiredConfirmation: t(
        'projectlessChat.deleteConfirm',
        'Permanently delete “{{title}}” from Orca and stop its agent? Markdown copies and working files in Default will remain.',
        { title }
      )
    })
    if (deleted && archived) {
      setArchived(sessionId, false)
    }
  }
  const archiveLabel = archived
    ? t('projectlessChat.restore', 'Restore chat')
    : t('projectlessChat.archive', 'Archive chat')
  const deleteLabel = t('bots.chats.delete', 'Delete chat')
  const elapsedLabel =
    chat.updatedAt !== undefined ? formatUiShortTimeAgo(chat.updatedAt, intlLocale, now) : ''
  return (
    <div
      data-archived={archived || undefined}
      className={cn(
        'group/chat flex h-8 min-w-0 items-center rounded-md text-worktree-sidebar-foreground/80 hover:bg-worktree-sidebar-accent focus-within:bg-worktree-sidebar-accent',
        archived && 'text-muted-foreground/60',
        current && 'bg-worktree-sidebar-accent font-medium text-worktree-sidebar-accent-foreground'
      )}
    >
      <button
        ref={row}
        type="button"
        title={title}
        data-current={current || undefined}
        aria-current={current ? 'page' : undefined}
        disabled={busy}
        onClick={() => void open()}
        className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md pl-2 pr-1 text-left text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring disabled:opacity-60"
      >
        <AgentTypeIcon agentType={agent} className={cn('shrink-0', archived && 'opacity-55')} />
        <span className={cn('truncate', archived && 'text-muted-foreground/60')}>{title}</span>
      </button>
      {elapsedLabel ? (
        <span
          data-projectless-time=""
          className="inline-flex min-w-[2.5em] shrink-0 items-center justify-end pr-2 whitespace-nowrap text-3xs leading-none tabular-nums text-muted-foreground/70 group-hover/chat:hidden group-has-[[data-projectless-actions]:has(:focus-visible)]/chat:hidden [@media(hover:none)]:hidden"
        >
          {elapsedLabel}
        </span>
      ) : null}
      <div
        data-projectless-actions=""
        className="flex shrink-0 items-center gap-0.5 pr-1 can-hover:pointer-events-none can-hover:max-w-0 can-hover:overflow-hidden can-hover:pr-0 can-hover:opacity-0 group-hover/chat:pointer-events-auto group-hover/chat:max-w-none group-hover/chat:overflow-visible group-hover/chat:pr-1 group-hover/chat:opacity-100 has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:max-w-none has-[:focus-visible]:overflow-visible has-[:focus-visible]:pr-1 has-[:focus-visible]:opacity-100"
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost-muted-destructive"
              disabled={busy}
              aria-label={deleteLabel}
              data-projectless-action="delete"
              onClick={() => void remove()}
            >
              <X className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {deleteLabel}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost-muted"
              disabled={busy}
              aria-label={archiveLabel}
              data-projectless-action={archived ? 'restore' : 'archive'}
              onClick={() => void archive()}
            >
              {archived ? (
                <ArchiveRestore className="size-3.5" />
              ) : (
                <Archive className="size-3.5" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {archiveLabel}
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

const CHAT_PAGE_SIZE = 25
const SHOW_ARCHIVED_KEY = 'orca.projectless.showArchived.v1'

function readShowArchived(): boolean {
  try {
    return localStorage.getItem(SHOW_ARCHIVED_KEY) === '1'
  } catch {
    return false
  }
}

export function ProjectlessChatSection() {
  return isWebClientLocation() ? null : <LocalChatSection />
}

function LocalChatSection() {
  const t = useTranslate()
  const { all, visible, archived, setArchived } = useProjectlessHistory()
  const [showArchived, setShowArchivedState] = useState(readShowArchived)
  const [filterMenuOpen, setFilterMenuOpen] = useState(false)
  const [visibleLimit, setVisibleLimit] = useState(CHAT_PAGE_SIZE)
  const displayed = showArchived ? all : visible
  const empty = displayed.length === 0
  const currentId = useAppStore((s) => {
    if (!s.projectlessChatOpen || s.activeView !== 'terminal' || s.floatingWorkspacePanelOpen) {
      return null
    }
    const surface = resolveFloatingWorkspaceSurfaceModel(s)
    return surface.kind === 'workspace'
      ? s.groupsByWorktree[worktreeId]?.find((group) => group.id === surface.focusedGroupId)
          ?.activeTabId
      : null
  })
  const collapsed = useAppStore((s) => s.collapsedGroups.has(PROJECTLESS_SECTION_KEY))
  const now = useNow(60_000, !collapsed && !empty)
  const title = t('projectlessChat.section', 'No project')
  const filterLabel = t('projectlessChat.filter', 'Filter chats')
  const showArchivedLabel =
    archived.length > 0
      ? `${t('projectlessChat.showArchived', 'Show archived chats')} (${archived.length})`
      : t('projectlessChat.showArchived', 'Show archived chats')

  const setShowArchived = (next: boolean) => {
    setShowArchivedState(next)
    try {
      localStorage.setItem(SHOW_ARCHIVED_KEY, next ? '1' : '0')
    } catch {
      // Best-effort preference persistence.
    }
  }

  useEffect(() => {
    if (collapsed) {
      setVisibleLimit(CHAT_PAGE_SIZE)
    }
  }, [collapsed])

  const currentIndex = currentId ? displayed.findIndex((chat) => chat.tab?.id === currentId) : -1
  const shownCount = Math.min(
    displayed.length,
    Math.max(visibleLimit, currentIndex >= 0 ? currentIndex + 1 : 0)
  )
  const shownChats = displayed.slice(0, shownCount)
  const remainingCount = displayed.length - shownChats.length

  const loadMore = () =>
    setVisibleLimit((count) =>
      Math.min(displayed.length, Math.max(count, shownCount) + CHAT_PAGE_SIZE)
    )

  return (
    <>
      <SidebarSectionHeader
        title={title}
        sectionId={PROJECTLESS_SECTION_KEY}
        fold={{
          collapsed,
          disabled: empty,
          label: collapsed
            ? t('sidebar.projectsSection.expand', 'Expand {{title}}', { title })
            : t('sidebar.projectsSection.collapse', 'Collapse {{title}}', { title }),
          onToggle: () => appStoreActions.toggleCollapsedGroup(PROJECTLESS_SECTION_KEY)
        }}
        actions={
          <>
            <div
              data-projectless-filter=""
              className={cn(
                'flex shrink-0 items-center',
                SIDEBAR_HEADER_REVEAL_ON_HOVER_CLASS,
                (filterMenuOpen || showArchived) && 'can-hover:opacity-100'
              )}
            >
              <SidebarOptionsPopover
                ariaLabel={filterLabel}
                tooltip={filterLabel}
                onMenuOpenChange={setFilterMenuOpen}
              >
                <SectionHeading section="filters" />
                <div className="px-1">
                  <FilterToggleRow
                    icon={<Archive className="size-3.5" />}
                    label={showArchivedLabel}
                    ariaLabel={t('projectlessChat.showArchived', 'Show archived chats')}
                    checked={showArchived}
                    onChange={setShowArchived}
                  />
                </div>
              </SidebarOptionsPopover>
            </div>
            <ProjectlessChatButton compact />
          </>
        }
      />
      {!collapsed && !empty && (
        <div
          role="group"
          aria-label={title}
          data-projectless-chat-list=""
          className="shrink-0 px-2 pb-2"
        >
          {shownChats.map((chat) => (
            <ChatRow
              key={chat.sessionId}
              chat={chat}
              current={!!chat.tab && chat.tab.id === currentId}
              archived={chat.archived === true}
              now={now}
              setArchived={setArchived}
            />
          ))}
          {remainingCount > 0 && (
            <ProjectlessLoadMore
              remaining={remainingCount}
              renderedCount={shownChats.length}
              onLoadMore={loadMore}
            />
          )}
        </div>
      )}
    </>
  )
}
