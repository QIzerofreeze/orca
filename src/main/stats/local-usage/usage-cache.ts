import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { LocalReport } from '../../../shared/diagnostics/local-usage'
import prices from '../../../shared/diagnostics/prices.json'

export function digest(value: string | Uint8Array) {
  return createHash('sha256').update(value).digest('hex')
}

type Kind = 'summary' | 'files'

// Pricing changes invalidate the summary, but leave parsed source records reusable.
const priceRevision = digest(JSON.stringify(prices))

function scope(kind: Kind) {
  return digest(
    JSON.stringify([
      homedir(),
      process.env.CODEX_HOME,
      process.env.CLAUDE_CONFIG_DIR,
      process.env.XDG_DATA_HOME,
      ...(kind === 'summary' ? [priceRevision] : [])
    ])
  )
}

export async function readCache<T>(profile: string, kind: Kind): Promise<T | null> {
  try {
    const raw = await readFile(join(profile, 'local-usage', `${kind}-v1.json`), 'utf8')
    const data = JSON.parse(raw)
    if (data.scope !== scope(kind) || data.checksum !== digest(JSON.stringify(data.value))) {
      return null
    }
    return data.value
  } catch {
    return null
  }
}

export async function saveCache(profile: string, kind: Kind, value: unknown) {
  const dir = join(profile, 'local-usage')
  const path = join(dir, `${kind}-v1.json`)
  const temp = `${path}.${randomUUID()}.tmp`
  try {
    await mkdir(dir, { recursive: true, mode: 0o700 })
    const checksum = digest(JSON.stringify(value))
    await writeFile(temp, JSON.stringify({ scope: scope(kind), checksum, value }), {
      flag: 'wx',
      mode: 0o600
    })
    await rename(temp, path)
  } catch {
    // A read-only profile must still get fresh results.
    await rm(temp, { force: true }).catch(() => {})
  }
}

export async function readUsageSummary(profile: string): Promise<LocalReport | null> {
  const report = await readCache<LocalReport>(profile, 'summary')
  if (
    !report ||
    !Array.isArray(report.buckets) ||
    !Number.isFinite(report.readAt) ||
    report.readAt > Date.now() ||
    Date.now() - report.readAt > 86400000
  ) {
    return null
  }
  return report
}
