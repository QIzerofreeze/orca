import { parentPort, workerData } from 'node:worker_threads'
import { scanLocalUsage } from './scan'
if (parentPort && typeof workerData === 'string') {
  const port = parentPort
  void scanLocalUsage(workerData).then(
    (report) => port.postMessage(report),
    () => port.postMessage(null)
  )
}
