import { mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { prepareChatFolder, saveProjectlessTurn } from './projectless-chat-directory'

let root: string
const sessionId = 'projectless-0e2c8b0a-46e8-478e-b6c6-8a3e832deab2'
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'orca-projectless-')))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

it('keeps each transcript with its original workspace even when the local override changes', async () => {
  const first = await prepareChatFolder({ workspaceDir: root })
  expect(first).toBe(join(root, 'Default'))
  expect(await prepareChatFolder({ workspaceDir: first })).toBe(first)
  const next = await prepareChatFolder({
    workspaceDir: root,
    hostSettingOverrides: { local: { defaultWorktreeLocation: join(root, '工作区') } }
  })
  expect(next).toBe(join(root, '工作区', 'Default'))
  await saveProjectlessTurn(first, sessionId, 42, 'original')
  await saveProjectlessTurn(first, sessionId, 42, 'duplicate')
  expect(await readFile(join(first, sessionId, '00000042.md'), 'utf8')).toBe('original')
  await expect(saveProjectlessTurn(first, '../another', 43, 'bad')).rejects.toThrow()
})

it('never overwrites a file named Default or follows a redirected session directory', async () => {
  const file = join(root, 'Default')
  await writeFile(file, 'keep')
  await expect(prepareChatFolder({ workspaceDir: root })).rejects.toThrow()
  expect(await readFile(file, 'utf8')).toBe('keep')
  const folder = await prepareChatFolder({ workspaceDir: join(root, 'work') })
  await symlink(root, join(folder, sessionId), 'junction')
  await expect(saveProjectlessTurn(folder, sessionId, 1, 'private')).rejects.toThrow()
  await expect(readFile(join(root, '00000001.md'))).rejects.toMatchObject({ code: 'ENOENT' })
})
