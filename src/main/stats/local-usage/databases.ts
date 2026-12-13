import { DatabaseSync } from 'node:sqlite'
import { basename } from 'node:path'
import { record } from '../../../shared/agent-hook-listener/providers/codex/codex-rollout-jsonl-format'
import type { Ledger, Entry } from './ledger'

type Field = number | Uint8Array
// Only inspect usage metadata. Length-delimited fields are views, never decoded as chat text.
function fields(raw: Field | undefined) {
  const values = new Map<number, Field[]>()
  if (!(raw instanceof Uint8Array)) {
    return values
  }
  let pos = 0
  function integer() {
    let result = 0
    for (let shift = 0; shift < 70 && pos < rawBytes.length; shift += 7) {
      const b = rawBytes[pos++]
      result += (b & 127) * 2 ** shift
      if (b < 128) {
        return result
      }
    }
    throw new Error('Invalid varint')
  }
  const rawBytes = raw
  while (pos < raw.length) {
    const tag = integer(),
      id = Math.floor(tag / 8)
    let value: Field
    switch (tag % 8) {
      case 0:
        value = integer()
        break
      case 1:
        pos += 8
        continue
      case 5:
        pos += 4
        continue
      case 2: {
        const length = integer()
        if (length > raw.length - pos) {
          throw new Error('Invalid length')
        }
        value = raw.subarray(pos, pos + length)
        pos += length
        break
      }
      default:
        throw new Error('Unknown metadata encoding')
    }
    const list = values.get(id) ?? []
    list.push(value)
    values.set(id, list)
  }
  return values
}

type Fields = ReturnType<typeof fields>
const first = (v: Fields, id: number) => v.get(id)?.[0]
const nested = (v: Fields, id: number) => fields(first(v, id))
const number = (v: Fields, id: number) => {
  const f = first(v, id)
  return typeof f === 'number' ? f : 0
}
function text(v: Fields, id: number) {
  const f = first(v, id)
  return f instanceof Uint8Array && f.length < 256 ? new TextDecoder().decode(f).trim() : ''
}
function stamp(v: Fields) {
  return number(v, 1) * 1000 + Math.floor(number(v, 2) / 1e6)
}
function name(v: string) {
  const normalized = v
    .toLowerCase()
    .replace(/\s*\(([^)]*)\)\s*$/, '-$1')
    .replace(/\s+/g, '-')
  return normalized.startsWith('claude-')
    ? normalized
        .replace(/^claude-(\d+(?:\.\d+)?)-(sonnet|opus|haiku)/, 'claude-$2-$1')
        .replaceAll('.', '-')
    : normalized
}
const known: Record<number, string> = {
  246: 'gemini-2.5-pro',
  312: 'gemini-2.5-flash',
  1016: 'gemini-3.1-pro',
  1036: 'gemini-3.1-pro',
  1037: 'gemini-3.1-pro',
  1026: 'claude-opus-4-6',
  1035: 'claude-sonnet-4-6',
  1196: 'gemini-3.6-flash',
  1266: 'gemini-3.6-flash',
  1298: 'gemini-3.7-flash-high',
  1299: 'gemini-3.7-flash-medium',
  1300: 'gemini-3.7-flash-low',
  1318: 'gemini-3.8-flash-high',
  1319: 'gemini-3.8-flash-medium',
  1320: 'gemini-3.8-flash-low',
  1402: 'claude-opus-5-5',
  1417: 'gemini-4-argon',
  1418: 'gemini-4-argon',
  1419: 'gemini-4-argon',
  1427: 'gemini-4-carbon',
  1437: 'gemini-4-carbon',
  1525: 'gemini-4-hydrogen',
  1526: 'gemini-4-hydrogen',
  1527: 'gemini-4-hydrogen',
  1532: 'gemini-4-neon',
  1533: 'gemini-4-neon',
  1537: 'gemini-pro-orchestrator-neon',
  1667: 'gemini-pro-orchestrator',
  1669: 'gemini-4-hydrogen-orchestrator',
  1681: 'gemini-pro-orchestrator-argon'
}
function agy(db: DatabaseSync, file: string, mtime: number, out: Ledger) {
  const tables = new Set(
    db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r) => r.name)
  )
  const meta = tables.has('trajectory_metadata_blob')
    ? db.prepare('SELECT data FROM trajectory_metadata_blob LIMIT 1').get()?.data
    : null
  const fallback = meta instanceof Uint8Array ? stamp(nested(fields(meta), 2)) : 0
  const models = new Map<number, string>()
  const aliases = new Map<string, string>()
  const candidates: { id: number; entry: Entry }[] = []
  for (const step of [false, true]) {
    if (!tables.has(step ? 'steps' : 'gen_metadata')) {
      continue
    }
    const query = step
      ? 'SELECT idx, metadata AS data FROM steps WHERE metadata IS NOT NULL'
      : 'SELECT idx, data FROM gen_metadata'
    for (const row of db.prepare(query).iterate()) {
      if (!(row.data instanceof Uint8Array)) {
        continue
      }
      try {
        const root = fields(row.data)
        const body = step ? root : nested(root, 1)
        const info = step ? nested(body, 24) : body
        const model = [text(info, step ? 12 : 19), text(info, step ? 8 : 21)]
          .map(name)
          .find((n) => /^(gemini-|claude-|gpt-)/.test(n))
        // Retry usage can omit its model ID when the primary usage already carries it.
        const primary = nested(body, step ? 9 : 4)
        const modelId = number(info, step ? 1 : 3) || number(primary, 1)
        if (model && modelId) {
          models.set(modelId, model)
        }
        const time = step
          ? stamp(nested(body, 8)) || stamp(nested(body, 1))
          : stamp(nested(nested(body, 9), 4))
        const usages = [
          primary,
          ...(body.get(step ? 28 : 17) ?? []).map((f) => nested(fields(f), 2))
        ]
        usages.forEach((u, i) => {
          const id = number(u, 1) || modelId
          const keys = [11, 12, 7]
            .map((k) => (text(u, k) ? `${k}:${text(u, k)}` : ''))
            .filter(Boolean)
          const key =
            keys.map((k) => aliases.get(k)).find(Boolean) ??
            keys[0] ??
            [basename(file), step, row.idx, i].join(':')
          for (const k of keys) {
            aliases.set(k, key)
          }
          if (!u.size) {
            return
          }
          candidates.push({
            id,
            entry: {
              time: time || fallback || mtime,
              model: model && (!modelId || modelId === id) ? model : '',
              key,
              provider: 'antigravity',
              input: number(u, 2),
              write: number(u, 4),
              read: number(u, 5),
              output: Math.max(number(u, 3), number(u, 9) + number(u, 10))
            }
          })
        })
      } catch {
        out.malformed++
      }
    }
  }
  for (const { id, entry } of candidates) {
    entry.model ||= models.get(id) ?? known[id] ?? `Antigravity ${id}`
    out.add(entry)
  }
}
function openCode(db: DatabaseSync, out: Ledger) {
  for (const row of db
    .prepare(
      "SELECT id, time_created, data FROM message WHERE json_extract(data, '$.role') = 'assistant'"
    )
    .iterate()) {
    const msg = record(JSON.parse(String(row.data)))
    const tokens = record(msg?.tokens)
    if (!tokens) {
      continue
    }
    const cache = record(tokens.cache)
    const time = Number(record(msg?.time)?.completed ?? row.time_created)
    const cost = Number(msg?.cost)
    out.add({
      provider: 'opencode',
      key: String(row.id),
      model: String(msg?.modelID ?? 'OpenCode'),
      time,
      input: Number(tokens.input ?? 0),
      read: Number(cache?.read ?? 0),
      write: Number(cache?.write ?? 0),
      output: Number(tokens.output ?? 0) + Number(tokens.reasoning ?? 0),
      reported: cost > 0 && Number.isFinite(cost) ? cost : undefined
    })
  }
}

export function readDatabase(
  path: string,
  mtime: number,
  provider: 'antigravity' | 'opencode',
  out: Ledger
) {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN')
    if (provider === 'antigravity') {
      agy(db, path, mtime, out)
    } else {
      openCode(db, out)
    }
  } finally {
    db.close()
  }
}
