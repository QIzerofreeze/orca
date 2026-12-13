import { basename } from 'node:path'
import { digest } from './usage-cache'
import type { Ledger, Entry } from './ledger'
import { processed } from '../../../shared/diagnostics/local-usage'
import { record } from '../../../shared/agent-hook-listener/providers/codex/codex-rollout-jsonl-format'

type Obj = Record<string, unknown>
const text = (x: unknown) => (typeof x === 'string' ? x : '')
const count = (x: unknown) => (typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 ? x : 0)
function usage(raw: unknown) {
  const u = record(raw)
  if (!u || typeof u.input_tokens !== 'number' || typeof u.output_tokens !== 'number') {
    return
  }
  const read = count(u.cached_input_tokens),
    write = count(u.cache_write_input_tokens)
  const input = u.input_tokens - read - write,
    output = u.output_tokens
  if (
    input < 0 ||
    (u.total_tokens !== undefined && u.total_tokens !== u.input_tokens + output) ||
    output < 0 ||
    !Number.isSafeInteger(input) ||
    !Number.isSafeInteger(output) ||
    count(u.reasoning_output_tokens) > output
  ) {
    return
  }
  return { input, output, read, write }
}

export type CodexCursor = {
  session: string
  model: string
  speed: string
  hasLedger: boolean
  anchor?: number
  previous?: ReturnType<typeof usage>
  lastTime: number
  lastSignature: string
  queued: Entry[]
}

export function codexReader(out: Ledger, file: string, cursor?: CodexCursor) {
  let {
    session = '',
    model = '',
    speed = '',
    hasLedger = false,
    anchor,
    previous,
    lastTime = 0,
    lastSignature = '',
    queued = []
  } = cursor ?? {}
  const checkpoint = (): CodexCursor => ({
    session,
    model,
    speed,
    hasLedger,
    anchor,
    previous,
    lastTime,
    lastSignature,
    queued
  })
  const accept = (row: Obj, time: number) => {
    const p = record(row.payload)
    if (!p) {
      return
    }
    if (row.type === 'session_meta' && !session) {
      session = digest(text(p.id) || text(p.session_id) || basename(file))
      const spawn = record(record(record(p.source)?.subagent)?.thread_spawn)
      if (p.forked_from_id || spawn?.parent_thread_id) {
        anchor = time
      }
      return
    }
    if (row.type === 'turn_context') {
      model = text(p.model) || model
      hasLedger = false
      return
    }
    if (p.type === 'thread_settings_applied') {
      speed = text(record(p.thread_settings)?.service_tier)
      return
    }
    const direct = row.type === 'token_usage_record'
    if (!model || (!direct && p.type !== 'token_count')) {
      return
    }
    const info = record(p.info)
    const last = usage(direct ? p.usage : info?.last_token_usage)
    const total = usage(info?.total_token_usage)
    const before = previous
    if (!direct && total) {
      previous = total
    }
    if (anchor !== undefined && time - anchor < 1000) {
      anchor = time
      return
    }
    anchor = undefined
    if (!last || !processed(last) || (!direct && hasLedger)) {
      return
    }
    const signature = JSON.stringify(last)
    const id = text(p.response_id)
    const entry: Entry = {
      ...last,
      time,
      model,
      provider: 'codex',
      speed: speed === 'priority' ? 'fast' : speed,
      key: id ? JSON.stringify([session, id]) : `${time}:${signature}`
    }
    if (direct) {
      if (!id) {
        queued.push(entry)
        hasLedger = false
        return
      }
      hasLedger = true
      for (const e of queued) {
        out.add(e)
      }
      queued = []
      out.add(entry)
      return
    }
    if (!total && signature === lastSignature) {
      return
    }
    if (total && before) {
      const fields = ['input', 'output', 'read', 'write'] as const
      if (fields.every((k) => before[k] === total[k])) {
        queued = []
        return
      }
      const reset = time > lastTime && fields.some((k) => total[k] < before[k])
      if (!reset && !fields.every((k) => total[k] - before[k] === last[k])) {
        // An older recorder can emit requests without response IDs before the cumulative checkpoint.
        if (
          !queued.length ||
          !fields.every((k) => total[k] - before[k] === queued.reduce((n, q) => n + q[k], 0))
        ) {
          queued = []
          out.malformed++
          return
        }
        for (const q of queued) {
          out.add(q)
        }
        queued = []
        return
      }
    }
    queued = []
    lastTime = time
    lastSignature = signature
    out.add(entry)
  }
  return { accept, checkpoint }
}
