import { readUsageSummary } from './usage-cache'
import { app } from 'electron'
import type { LocalReport } from '../../../shared/diagnostics/local-usage'
import { spawnWorkerThread } from '../../worker-threads/worker-thread-spawn'
import {
  currentWorkerEntryLayout,
  resolveWorkerThreadEntryPath
} from '../../worker-threads/worker-thread-entry-path'

let scanning: Promise<LocalReport> | undefined
export function requestLocalUsage(cachedOnly = false): Promise<LocalReport | null> {
  if (cachedOnly) {
    return readUsageSummary(app.getPath('userData'))
  }
  if (scanning) {
    return scanning
  }
  scanning = new Promise<LocalReport>((resolve, reject) => {
    const path = resolveWorkerThreadEntryPath(
      currentWorkerEntryLayout(__dirname),
      'local-usage-worker-entry.js'
    )
    const worker = spawnWorkerThread(path, {
      name: 'orca-usage-scan',
      workerData: app.getPath('userData')
    })
    const fail = () => reject(new Error('Local usage scan failed'))
    const timer = setTimeout(() => {
      void worker.terminate()
      fail()
    }, 120000)
    worker.once('message', (report: LocalReport | null) => (report ? resolve(report) : fail()))
    worker.once('error', fail)
    worker.once('exit', () => {
      clearTimeout(timer)
      fail()
    })
  }).finally(() => {
    scanning = undefined
  })
  return scanning
}
