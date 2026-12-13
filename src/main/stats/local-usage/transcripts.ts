import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { codexReader, type CodexCursor } from './codex-reader'
import { basename } from 'node:path'
import {
  parseMuseUsageLine,
  type MuseUsageParseContext
} from '../../muse-usage/muse-usage-record-parser'
import type { Ledger } from './ledger'
import type { LocalProvider } from '../../../shared/diagnostics/local-usage'
import { record } from '../../../shared/agent-hook-listener/providers/codex/codex-rollout-jsonl-format'

type Obj = Record<string, unknown>
const text = (x: unknown) => (typeof x === 'string' ? x : '')
const count = (x: unknown) => (typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 ? x : 0)
const amount = (x: unknown) =>
  typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : undefined
function claude(row: Obj, time: number, out: Ledger) {
  const msg = record(row.message)
  const usage = record(msg?.usage)
  if (!msg || !usage || row.type !== 'assistant') {
    return
  }
  const key =
    text(msg.id) || text(row.requestId)
      ? JSON.stringify([msg.id, row.requestId])
      : text(row.uuid) || String(time)
  function append(u: Obj, model: string, suffix: string) {
    if (!model || model === '<synthetic>') {
      return
    }
    out.add({
      provider: 'claude',
      time,
      key: key + suffix,
      model,
      input: count(u.input_tokens),
      output: count(u.output_tokens),
      read: count(u.cache_read_input_tokens),
      write: count(u.cache_creation_input_tokens),
      hourWrite: count(record(u.cache_creation)?.ephemeral_1h_input_tokens),
      reported: suffix ? undefined : amount(row.costUSD),
      speed: text(u.speed)
    })
  }
  append(usage, text(msg.model), '')
  if (Array.isArray(usage.iterations)) {
    usage.iterations.forEach((val, i) => {
      const entry = record(val)
      if (entry?.type === 'advisor_message') {
        append(entry, text(entry.model), `#${i}`)
      }
    })
  }
}

function grok(row: Obj, out: Ledger) {
  const params = record(row.params),
    update = record(params?.update),
    u = record(update?.usage)
  if (update?.sessionUpdate !== 'turn_completed' || !u) {
    return
  }
  const ts = count(record(params?._meta)?.agentTimestampMs) || count(row.timestamp)
  if (!ts) {
    return
  }
  const models = record(u.modelUsage) ?? {}
  for (const [model, value] of Object.entries(Object.keys(models).length ? models : { grok: u })) {
    const m = record(value)
    if (!m) {
      continue
    }
    const read = count(m.cachedReadTokens),
      write = count(m.cacheCreationTokens),
      ticks = amount(m.costUsdTicks)
    out.add({
      provider: 'grok',
      key: JSON.stringify([params?.sessionId, update.prompt_id ?? ts, model]),
      time: ts < 1e12 ? ts * 1000 : ts,
      model,
      input: Math.max(0, count(m.inputTokens) - read - write),
      output: count(m.outputTokens),
      read,
      write,
      calls: count(m.modelCalls),
      reported: ticks === undefined ? undefined : ticks / 1e10
    })
  }
}

const markers = {
  claude: /^\s*\{.*?"usage"\s*:/,
  codex: /"(?:token_usage_record|token_count|session_meta|turn_context|thread_settings_applied)"/,
  grok: /turn_completed/
}
export async function readTranscript(
  path: string,
  provider: Exclude<LocalProvider, 'antigravity' | 'opencode'>,
  out: Ledger,
  range?: { start: number; end: number; cursor?: CodexCursor }
) {
  const codex = codexReader(out, path, range?.cursor)
  const context: MuseUsageParseContext = {
    sessionId: basename(path),
    cwd: null,
    currentModel: null
  }
  const input = createReadStream(path, { encoding: 'utf8', start: range?.start, end: range?.end })
  const lines = createInterface({ input, crlfDelay: Infinity })
  try {
    for await (const line of lines) {
      if (provider === 'muse') {
        for (const e of parseMuseUsageLine(line, context)) {
          out.add({
            provider,
            key: e.eventKey,
            model: e.model ?? 'Muse',
            time: Date.parse(e.timestamp),
            read: e.cachedInputTokens,
            input: e.inputTokens - e.cachedInputTokens,
            write: 0,
            output: e.outputTokens
          })
        }
        continue
      }
      if (!markers[provider].test(line)) {
        continue
      }
      let row: Obj | undefined
      try {
        row = record(JSON.parse(line))
      } catch {
        out.malformed++
        continue
      }
      if (!row) {
        continue
      }
      const time = Date.parse(text(row.timestamp))
      if (provider === 'claude') {
        claude(row, time, out)
      } else if (provider === 'grok') {
        grok(row, out)
      } else {
        codex.accept(row, time)
      }
    }
  } finally {
    input.destroy()
  }
  return provider === 'codex' ? codex.checkpoint() : undefined
}
