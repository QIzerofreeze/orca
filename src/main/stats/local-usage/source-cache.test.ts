import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { scanLocalUsage } from './scan'
import { readUsageSummary } from './usage-cache'

const timestamp = '2025-01-01T09:00:00.000Z'
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2025-01-01T10:00:00.000Z'))
})
afterEach(() => {
  vi.useRealTimers()
})
const line = (type: string, payload: object) => `${JSON.stringify({ timestamp, type, payload })}\n`
const turn = line('turn_context', { model: 'gpt-5' })
const response = (id: string, input: number) =>
  line('token_usage_record', {
    response_id: id,
    usage: { input_tokens: input, output_tokens: 1 }
  })

it('resumes a Codex turn without counting duplicate responses or losing a split final line', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'usage-resume-'))
  try {
    const path = join(dir, 'private-session.jsonl')
    const scan = () => scanLocalUsage(dir, [['codex', dir]])
    const first = line('session_meta', { id: 'private-id' }) + turn + response('private-key', 10)
    await writeFile(path, first)
    const initial = await scan()
    expect(initial.buckets).toMatchObject([{ input: 10, output: 1 }])
    expect(await readUsageSummary(dir)).toEqual(initial)
    const cache = join(dir, 'local-usage', 'files-v1.json')
    expect(await readFile(cache, 'utf8')).not.toContain('private-')
    await appendFile(path, response('private-key', 10) + response('next', 20))
    expect((await scan()).buckets).toMatchObject([{ input: 30, output: 2 }])
    const last = response('final', 40)
    await appendFile(path, last.slice(0, -7))
    expect((await scan()).buckets).toMatchObject([{ input: 30, output: 2 }])
    await appendFile(path, last.slice(-7))
    const full = await scan()
    expect(full.buckets).toMatchObject([{ input: 70, output: 3 }])
    await writeFile(cache, '{broken')
    expect((await scan()).buckets).toEqual(full.buckets)
    await writeFile(path, turn + response('replacement', 5))
    expect((await scan()).buckets).toMatchObject([{ input: 5, output: 1 }])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

it('does not leak merged Claude updates into the remaining file after another file is removed', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'usage-merge-'))
  try {
    const scan = () => scanLocalUsage(dir, [['claude', dir]])
    const write = async (name: string, n: number) =>
      writeFile(
        join(dir, name),
        `${JSON.stringify({
          timestamp,
          type: 'assistant',
          requestId: 'q',
          message: { id: 'm', model: 'custom', usage: { input_tokens: 10, output_tokens: n } }
        })}\n`
      )
    await write('a.jsonl', 1)
    await write('b.jsonl', 7)
    expect((await scan()).buckets).toMatchObject([{ input: 10, output: 7 }])
    await rm(join(dir, 'b.jsonl'))
    expect((await scan()).buckets).toMatchObject([{ input: 10, output: 1 }])
    await rm(join(dir, 'a.jsonl'))
    expect((await scan()).buckets).toEqual([])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
