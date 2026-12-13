import { readdir, realpath } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { homedir } from 'node:os'
import type { LocalProvider, LocalReport } from '../../../shared/diagnostics/local-usage'
import { openSourceCache } from './source-cache'
import { saveCache } from './usage-cache'
import { Ledger } from './ledger'

function sourceRoots(profile: string) {
  const home = homedir()
  const data = process.env.XDG_DATA_HOME || join(home, '.local', 'share')
  const roots: [LocalProvider, string][] = []
  for (const dir of new Set([
    process.env.CODEX_HOME,
    join(home, '.codex'),
    join(profile, 'codex-runtime-home', 'home')
  ])) {
    if (dir) {
      for (const folder of ['sessions', 'archived_sessions']) {
        roots.push(['codex', join(dir, folder)])
      }
    }
  }
  for (const dir of new Set([process.env.CLAUDE_CONFIG_DIR, join(home, '.claude')])) {
    if (dir) {
      roots.push(['claude', join(dir, 'projects')])
    }
  }
  roots.push(
    ['muse', join(data, 'muse', 'sessions')],
    ['opencode', join(data, 'opencode')],
    ['grok', join(home, '.grok', 'sessions')]
  )
  for (const folder of ['antigravity-cli', 'antigravity', 'antigravity-ide']) {
    roots.push(['antigravity', join(home, '.gemini', folder, 'conversations')])
  }
  roots.push(['antigravity', join(profile, 'agy-sessions')])
  return roots
}

export async function scanLocalUsage(
  profile: string,
  roots = sourceRoots(profile)
): Promise<LocalReport> {
  const cache = await openSourceCache(profile)
  const out = new Ledger()
  const seen = new Set<string>()
  let files = 0,
    failed = 0
  async function walk(provider: LocalProvider, dir: string, depth: number) {
    const items = await readdir(dir, { withFileTypes: true })
    for (const item of items) {
      const path = join(dir, item.name)
      if (item.isDirectory() && depth < 12 && provider !== 'opencode') {
        await walk(provider, path, depth + 1).catch(() => {
          failed++
        })
        continue
      }
      if (!item.isFile()) {
        continue
      }
      if (
        provider === 'antigravity'
          ? basename(dir) !== 'conversations' || !item.name.endsWith('.db')
          : provider === 'opencode'
            ? !/^opencode(?:-[\w.-]+)?\.db$/.test(item.name)
            : provider === 'muse'
              ? item.name !== 'session.jsonl'
              : provider === 'grok'
                ? item.name !== 'updates.jsonl'
                : !item.name.endsWith('.jsonl')
      ) {
        continue
      }
      try {
        const canonical = await realpath(path)
        if (seen.has(canonical)) {
          continue
        }
        seen.add(canonical)
        if (await cache.collect(canonical, provider, out)) {
          files++
        }
      } catch {
        failed++
      }
    }
  }
  for (const [id, dir] of roots) {
    try {
      await walk(id, dir, 0)
    } catch (err) {
      if (!(err instanceof Error && 'code' in err && err.code === 'ENOENT')) {
        failed++
      }
    }
  }
  const cutoff = Date.now() - 91 * 86400000
  const report = {
    readAt: Date.now(),
    files,
    failed,
    malformed: out.malformed,
    buckets: out.buckets().filter((b) => b.hour >= cutoff && b.hour <= Date.now())
  }
  await cache.save()
  if (!failed) {
    await saveCache(profile, 'summary', report)
  }
  return report
}
