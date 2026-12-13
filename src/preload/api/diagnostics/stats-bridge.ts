import type { LocalReport } from '../../../shared/diagnostics/local-usage'
import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'

export const statsApi = {
  getCachedLocalUsage: (): Promise<LocalReport | null> =>
    ipcRenderer.invoke('stats:local-usage', true),
  scanLocalUsage: (): Promise<LocalReport> => ipcRenderer.invoke('stats:local-usage'),
  getSummary: (): Promise<{
    totalAgentsSpawned: number
    totalPRsCreated: number
    totalAgentTimeMs: number
    firstEventAt: number | null
  }> => ipcRenderer.invoke('stats:summary')
} satisfies PreloadApi['stats']
