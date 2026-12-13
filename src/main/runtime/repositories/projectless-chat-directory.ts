import { isFloatingWorkspaceSelector } from '../../../shared/workspace/identity/floating-workspace-worktree'
import type { StructuredAgentSessionCreateIntentInput } from '../agent-session/ownership/structured-agent-session-create-adoption'
import { constants } from 'node:fs'
import { access, lstat, mkdir, realpath, writeFile } from 'node:fs/promises'
import { basename, join, resolve, isAbsolute } from 'node:path'
import { isProjectlessChatId } from '../../../shared/agent-session/identity/projectless-chat'
import { getDefaultCreateProjectParent } from './default-create-project-parent'

export async function floatingChatFolder(
  input: StructuredAgentSessionCreateIntentInput,
  store: { getSettings: () => Parameters<typeof getDefaultCreateProjectParent>[0] },
  ordinaryFolder: () => Promise<string>
): Promise<string | undefined> {
  if (!isFloatingWorkspaceSelector(input.worktree)) {
    return undefined
  }
  if (input.resumeFrom || input.forkFrom || !isProjectlessChatId(input.envelope.sessionId)) {
    return ordinaryFolder()
  }
  return prepareChatFolder(store.getSettings())
}

/** Resolve on the host just like Create project, but never register a project or initialize Git. */
export async function prepareChatFolder(
  settings: Parameters<typeof getDefaultCreateProjectParent>[0]
): Promise<string> {
  const parent = resolve(getDefaultCreateProjectParent(settings))
  await mkdir(parent, { recursive: true, mode: 0o700 })
  const root = await realpath(parent)
  const directory = basename(parent) === 'Default' ? root : join(root, 'Default')
  await mkdir(directory, { recursive: true, mode: 0o700 })
  await checkDirectory(directory)
  await access(directory, constants.R_OK | constants.W_OK | constants.X_OK)
  return directory
}

async function checkDirectory(directory: string): Promise<void> {
  const info = await lstat(directory)
  if (
    !info.isDirectory() ||
    info.isSymbolicLink() ||
    resolve(await realpath(directory)) !== directory
  ) {
    throw new Error('Default must be a directory inside the workspace')
  }
}

/** Each reply owns a new file. Replayed events must never replace an existing file or follow a link. */
export async function saveProjectlessTurn(
  directory: string,
  sessionId: string,
  sequence: number,
  markdown: string
): Promise<void> {
  if (
    !isProjectlessChatId(sessionId) ||
    !Number.isSafeInteger(sequence) ||
    !isAbsolute(directory) ||
    basename(directory) !== 'Default'
  ) {
    throw new Error('Invalid chat destination')
  }
  await checkDirectory(directory)
  const folder = join(directory, sessionId)
  await mkdir(folder, { recursive: true, mode: 0o700 })
  await checkDirectory(folder)
  const file = join(folder, `${String(sequence).padStart(8, '0')}.md`)
  try {
    await writeFile(file, markdown, { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (
      !(typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST')
    ) {
      throw error
    }
  }
}
