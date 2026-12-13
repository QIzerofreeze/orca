import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { isProjectlessTab } from '@/components/floating-terminal/workspace/projectless-chat-view'
import { readNativeChatComposerDraft } from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { structuredAgentSessionDraftScopeKey } from '@/components/native-chat/drafts/native-chat-draft-scope'
import { translate } from '@/i18n/i18n'
import { recomputeOn } from '@/lib/recompute-on'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import { useAppStore } from '@/store/index'
import { isProjectlessChatId } from '../../../../../shared/agent-session/identity/projectless-chat'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import { FLOATING_TERMINAL_WORKTREE_ID as worktreeId } from '../../../../../shared/workspace/identity/floating-workspace-id'

export type ProjectlessChat = {
  sessionId: string
  agent?: string
  name?: string | null
  updatedAt?: number
  archived?: boolean
  tab?: Tab
}

const archiveKey = 'orca.projectless.archived.v1'
const deletedIds = new Set<string>()
let deletedRevision = 0
const deletedListeners = new Set<() => void>()

function readArchive(): Set<string> {
  const parsed: unknown = JSON.parse(localStorage.getItem(archiveKey) ?? '[]')
  if (!Array.isArray(parsed)) {
    throw new Error('Invalid chat archive')
  }
  return new Set(parsed.filter((id) => typeof id === 'string' && isProjectlessChatId(id)))
}

function initialArchive(): Set<string> {
  try {
    return readArchive()
  } catch {
    return new Set<string>()
  }
}

let archiveCache: Set<string> = initialArchive()
const archiveListeners = new Set<() => void>()
let storageListenerAttached = false

function emitArchiveChange(): void {
  for (const listener of archiveListeners) {
    listener()
  }
}

function ensureStorageListener(): void {
  if (storageListenerAttached || typeof window === 'undefined') {
    return
  }
  storageListenerAttached = true
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key === archiveKey) {
      archiveCache = initialArchive()
      emitArchiveChange()
    }
  })
}

function subscribeArchive(listener: () => void): () => void {
  ensureStorageListener()
  archiveListeners.add(listener)
  return () => archiveListeners.delete(listener)
}

function getArchiveSnapshot(): ReadonlySet<string> {
  return archiveCache
}

export function useProjectlessArchiveIds(): ReadonlySet<string> {
  return useSyncExternalStore(subscribeArchive, getArchiveSnapshot, getArchiveSnapshot)
}

export function useProjectlessChatArchived(sessionId: string | null): boolean {
  return useSyncExternalStore(
    subscribeArchive,
    () => (sessionId !== null ? archiveCache.has(sessionId) : false),
    () => (sessionId !== null ? archiveCache.has(sessionId) : false)
  )
}

export function setProjectlessChatArchived(id: string, value: boolean): boolean {
  if (!isProjectlessChatId(id)) {
    return false
  }
  try {
    const next = readArchive()
    if (value) {
      next.add(id)
    } else {
      next.delete(id)
    }
    localStorage.setItem(archiveKey, JSON.stringify([...next]))
    archiveCache = next
    emitArchiveChange()
    return true
  } catch {
    toast.error(translate('projectlessChat.archiveFailed', 'Could not save the archive list.'))
    return false
  }
}

function subscribeDeleted(listener: () => void): () => void {
  deletedListeners.add(listener)
  return () => deletedListeners.delete(listener)
}

function readDeletedRevision(): number {
  return deletedRevision
}

export function noteDeletedProjectlessChat(sessionId: string): void {
  if (!isProjectlessChatId(sessionId)) {
    return
  }
  let changed = !deletedIds.has(sessionId)
  if (changed) {
    deletedIds.add(sessionId)
  }
  let archiveChanged = false
  try {
    const next = readArchive()
    if (next.delete(sessionId)) {
      localStorage.setItem(archiveKey, JSON.stringify([...next]))
      archiveCache = next
      archiveChanged = true
      changed = true
    }
  } catch {
    // Archive cleanup is best-effort once the host has deleted the chat.
  }
  if (archiveChanged) {
    emitArchiveChange()
  }
  if (changed) {
    deletedRevision += 1
    for (const listener of deletedListeners) {
      listener()
    }
  }
}

export function hasProjectlessComposerDraft(sessionId: string): boolean {
  const draft = readNativeChatComposerDraft(structuredAgentSessionDraftScopeKey(sessionId))
  return draft.text.trim().length > 0 || draft.images.length > 0
}

export function findReusableProjectlessBlankSessionId(): string | null {
  const feed = getStructuredAgentSessionStatusFeed({ kind: 'local' })
  const candidates: { sessionId: string; hasDraft: boolean; updatedAt: number }[] = []
  for (const note of feed.getNamingSnapshot().values()) {
    if (
      isProjectlessChatId(note.sessionId) &&
      !deletedIds.has(note.sessionId) &&
      !archiveCache.has(note.sessionId) &&
      note.hasMessages === false &&
      !isProjectlessChatStarted(note.sessionId)
    ) {
      candidates.push({
        sessionId: note.sessionId,
        hasDraft: hasProjectlessComposerDraft(note.sessionId),
        updatedAt: note.updatedAt ?? 0
      })
    }
  }
  candidates.sort((left, right) => {
    if (left.hasDraft !== right.hasDraft) {
      return left.hasDraft ? -1 : 1
    }
    return right.updatedAt - left.updatedAt
  })
  return candidates[0]?.sessionId ?? null
}

export function isProjectlessChatStarted(sessionId: string): boolean {
  const feed = getStructuredAgentSessionStatusFeed({ kind: 'local' })
  if (feed.getNamingSnapshot().get(sessionId)?.hasMessages) {
    return true
  }
  const summary = feed.getSnapshot().get(sessionId)
  return Boolean(
    summary &&
    (summary.status !== null ||
      summary.latestPrompt.length > 0 ||
      summary.turnOutcome !== undefined ||
      summary.hostExecutionOwned === true ||
      Boolean(summary.lastAssistantMessage))
  )
}

function createSavedProjectlessReader(
  feed: ReturnType<typeof getStructuredAgentSessionStatusFeed>
): () => ProjectlessChat[] {
  let revision = -1
  let saved: ProjectlessChat[] = []
  return () => {
    if (revision !== feed.getNamingRevision()) {
      revision = feed.getNamingRevision()
      const rows: ProjectlessChat[] = []
      for (const note of feed.getNamingSnapshot().values()) {
        if (isProjectlessChatId(note.sessionId) && note.hasMessages === true) {
          rows.push({
            sessionId: note.sessionId,
            agent: note.agent,
            name: note.conversationName,
            updatedAt: note.updatedAt
          })
        }
      }
      saved = rows.toReversed()
    }
    return saved
  }
}

export function useProjectlessHistory() {
  const archive = useProjectlessArchiveIds()
  const deletedVersion = useSyncExternalStore(
    subscribeDeleted,
    readDeletedRevision,
    readDeletedRevision
  )
  const tabs = useAppStore((s) => s.unifiedTabsByWorktree[worktreeId])
  const feed = getStructuredAgentSessionStatusFeed({ kind: 'local' })
  useEffect(() => feed.activate(), [feed])
  const readSaved = useMemo(() => createSavedProjectlessReader(feed), [feed])
  const saved = useSyncExternalStore(feed.subscribe, readSaved, readSaved)
  const chats = useMemo(
    () =>
      recomputeOn([deletedVersion], () => {
        const savedById = new Map(saved.map((chat) => [chat.sessionId, chat]))
        const open = tabs?.filter(isProjectlessTab).sort((a, b) => b.createdAt - a.createdAt) ?? []
        const byId = new Map<string, ProjectlessChat>()
        for (const tab of open) {
          if (
            !deletedIds.has(tab.entityId) &&
            (savedById.has(tab.entityId) || isProjectlessChatStarted(tab.entityId))
          ) {
            const savedChat = savedById.get(tab.entityId)
            byId.set(tab.entityId, {
              sessionId: tab.entityId,
              agent: tab.agentSessionAgent ?? savedChat?.agent,
              name: savedChat?.name,
              updatedAt: savedChat?.updatedAt ?? tab.createdAt,
              tab
            })
          }
        }
        for (const chat of saved) {
          if (!deletedIds.has(chat.sessionId) && !byId.has(chat.sessionId)) {
            byId.set(chat.sessionId, chat)
          }
        }
        const ordered = [...byId.values()]
          .map((chat) => ({ ...chat, archived: archive.has(chat.sessionId) }))
          .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
        const visible: ProjectlessChat[] = []
        const archived: ProjectlessChat[] = []
        for (const chat of ordered) {
          const group = chat.archived ? archived : visible
          group.push(chat)
        }
        return { all: ordered, visible, archived }
      }),
    [archive, deletedVersion, saved, tabs]
  )

  return { ...chats, setArchived: setProjectlessChatArchived }
}
