import { open, stat } from 'node:fs/promises'
import type { LocalProvider } from '../../../shared/diagnostics/local-usage'
import { Ledger, type Entry } from './ledger'
import { readDatabase } from './databases'
import { readTranscript } from './transcripts'
import type { CodexCursor } from './codex-reader'
import { digest, readCache, saveCache } from './usage-cache'

type Fingerprint = { identity: string; size: number; modified: number; stamp: string }
type CachedFile = Fingerprint & {
  boundary?: string
  cursor?: CodexCursor
  entries: Entry[]
  malformed: number
}

async function fingerprint(path: string, provider: LocalProvider): Promise<Fingerprint> {
  const info = await stat(path, { bigint: true })
  const identity = [info.dev, info.ino, info.birthtimeNs].join(':')
  let modified = Number(info.mtimeMs)
  const stamp = [identity, info.size, info.mtimeNs, info.ctimeNs]
  if (provider === 'antigravity') {
    stamp.push('agy-v2')
  }
  if (provider === 'antigravity' || provider === 'opencode') {
    try {
      const wal = await stat(`${path}-wal`, { bigint: true })
      modified = Math.max(modified, Number(wal.mtimeMs))
      stamp.push(wal.ino, wal.size, wal.mtimeNs, wal.ctimeNs)
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
        throw error
      }
    }
  }
  return { identity, size: Number(info.size), modified, stamp: stamp.join(':') }
}

// Only resume at a complete line, with matching bytes at the start and previous EOF.
async function boundary(path: string, size: number) {
  if (!size) {
    return
  }
  const file = await open(path, 'r')
  try {
    const length = Math.min(4096, size)
    const bytes = Buffer.alloc(length * 2)
    const head = await file.read(bytes, 0, length, 0)
    const tail = await file.read(bytes, length, length, size - length)
    if (head.bytesRead === length && tail.bytesRead === length && bytes.at(-1) === 10) {
      return digest(bytes)
    }
    return undefined
  } finally {
    await file.close()
  }
}

async function parse(
  path: string,
  provider: LocalProvider,
  info: Fingerprint,
  old?: CachedFile
): Promise<CachedFile> {
  const delta = new Ledger()
  let prior: CachedFile | undefined
  let cursor: CodexCursor | undefined
  let mark: string | undefined
  if (provider === 'antigravity' || provider === 'opencode') {
    readDatabase(path, info.modified, provider, delta)
  } else if (info.size > 0) {
    if (provider !== 'muse') {
      if (
        old?.boundary &&
        old.identity === info.identity &&
        old.size < info.size &&
        old.boundary === (await boundary(path, old.size))
      ) {
        prior = old
      }
      mark = await boundary(path, info.size)
    }
    cursor = await readTranscript(path, provider, delta, {
      start: prior?.size ?? 0,
      end: info.size - 1,
      cursor: prior?.cursor
    })
  }
  const entries = delta.records().map((e) => ({ ...e, key: digest(e.key) }))
  return {
    ...info,
    boundary: mark,
    cursor,
    entries: prior ? prior.entries.concat(entries) : entries,
    malformed: (prior?.malformed ?? 0) + delta.malformed
  }
}

export async function openSourceCache(profile: string) {
  const cached = (await readCache<Record<string, CachedFile>>(profile, 'files')) ?? {}
  const retained: Record<string, CachedFile> = {}
  let dirty = false
  return {
    async collect(path: string, provider: LocalProvider, out: Ledger) {
      const key = digest(`${provider}:${path}`)
      const old = cached[key]
      const db = provider === 'opencode' || provider === 'antigravity'
      const info = await fingerprint(path, provider)
      if (info.modified < Date.now() - 92 * 86400000) {
        return false
      }
      const hit = old?.stamp === info.stamp
      const file = hit ? old : await parse(path, provider, info, old)
      if (!hit) {
        dirty = true
      }
      if (hit || !db || (await fingerprint(path, provider)).stamp === info.stamp) {
        retained[key] = file
      }
      // Ledger merges overlapping requests across files in place. Keep per-file values independent.
      for (const e of file.entries) {
        out.add({ ...e })
      }
      out.malformed += file.malformed
      return true
    },
    async save() {
      if (dirty || Object.keys(retained).length !== Object.keys(cached).length) {
        await saveCache(profile, 'files', retained)
      }
    }
  }
}
