import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import { readDatabase } from './databases'
import { Ledger } from './ledger'

it('prices a retry without its own model ID using the primary Antigravity usage', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'usage-agi-'))
  try {
    const path = join(dir, 'usage.db')
    const db = new DatabaseSync(path)
    try {
      db.exec('CREATE TABLE steps(idx INTEGER, metadata BLOB)')
      // Field 9 identifies Argon (1417). Field 28 contains a retry with only input and output.
      const metadata = Buffer.from([0x4a, 5, 8, 0x89, 0x0b, 16, 1, 0xe2, 1, 6, 18, 4, 16, 2, 24, 3])
      db.prepare('INSERT INTO steps VALUES (1, ?)').run(metadata)
    } finally {
      db.close()
    }
    const ledger = new Ledger()
    readDatabase(path, 1700000000000, 'antigravity', ledger)
    const buckets = ledger.buckets()
    expect(buckets).toMatchObject([
      { model: 'gemini-4-argon', input: 3, output: 3, priced: 6, unpriced: 0 }
    ])
    expect(buckets[0].cost).toBeCloseTo(0.000072, 10)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

it('strips stacked Antigravity tier suffixes when pricing while retaining the raw model label', () => {
  const ledger = new Ledger()
  ledger.add({
    provider: 'antigravity',
    model: 'gemini-4-hydrogen-tiered-high',
    key: 'request',
    time: 1700000000000,
    input: 1000000,
    read: 1000000,
    write: 0,
    output: 1000000
  })
  const [row] = ledger.buckets()
  expect(row.model).toBe('gemini-4-hydrogen-tiered-high')
  expect(row.cost).toBeCloseTo(9.075, 8)
})
