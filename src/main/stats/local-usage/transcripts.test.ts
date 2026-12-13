import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { Ledger } from './ledger'
import { readTranscript } from './transcripts'

async function parse(provider: 'codex' | 'claude', rows: object[]) {
  const dir = await mkdtemp(join(tmpdir(), 'orca-usage-'))
  try {
    const file = join(dir, 'test.jsonl')
    const lines = rows.map((row, i) =>
      JSON.stringify({ ...row, timestamp: new Date(1700000000000 + i * 1000).toISOString() })
    )
    await writeFile(file, lines.join('\n'))
    const ledger = new Ledger()
    await readTranscript(file, provider, ledger)
    return ledger.buckets()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

const turn = { type: 'turn_context', payload: { model: 'gpt-5' } }
const usage = {
  input_tokens: 100,
  cached_input_tokens: 80,
  output_tokens: 10,
  reasoning_output_tokens: 6,
  total_tokens: 110
}
const checkpoint = {
  type: 'event_msg',
  payload: { type: 'token_count', info: { last_token_usage: usage, total_token_usage: usage } }
}

it('counts a Codex response once across ledger retries and token checkpoints', async () => {
  const event = { type: 'token_usage_record', payload: { response_id: 'r1', usage } }
  const rows = await parse('codex', [turn, event, event, checkpoint, turn, checkpoint])
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ input: 20, read: 80, output: 10, priced: 110 })
  expect(rows[0].cost).toBeCloseTo(0.000135, 10)
  expect(rows[0].savings).toBeCloseTo(0.00009, 10)
})

it('counts only new Codex checkpoints and rejects inconsistent totals', async () => {
  const invalid = { ...usage, total_tokens: 120 }
  const bad = { type: 'token_usage_record', payload: { response_id: 'bad', usage: invalid } }
  const rows = await parse('codex', [turn, checkpoint, checkpoint, bad])
  expect(rows).toMatchObject([{ input: 20, read: 80, output: 10, priced: 110 }])
})

it('merges Claude streaming updates and accounts for advisor tokens separately', async () => {
  const update = (output: number) => ({
    type: 'assistant',
    requestId: 'request',
    costUSD: 0.03,
    message: {
      id: 'm',
      model: 'custom',
      usage: {
        input_tokens: 5,
        cache_read_input_tokens: 10,
        cache_creation_input_tokens: 8,
        output_tokens: output,
        iterations: [
          { type: 'advisor_message', model: 'other', input_tokens: 12, output_tokens: 2 }
        ]
      }
    }
  })
  const rows = await parse('claude', [update(1), update(4)])
  expect(rows).toMatchObject([
    { input: 5, read: 10, write: 8, output: 4, cost: 0.03, priced: 27 },
    { input: 12, output: 2, unpriced: 14, priced: 0 }
  ])
})
