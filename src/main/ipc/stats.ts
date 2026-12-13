import { getTrustedUIRendererWebContents } from './ui'
import { ipcMain } from 'electron'
import type { StatsCollector } from '../stats/collector'

export function registerStatsHandlers(stats: StatsCollector): void {
  ipcMain.handle('stats:local-usage', async (event, cachedOnly?: boolean) => {
    if (
      event.sender !== getTrustedUIRendererWebContents() ||
      event.senderFrame !== event.sender.mainFrame
    ) {
      throw new Error('Main window only')
    }
    const { requestLocalUsage } = await import('../stats/local-usage/request')
    return requestLocalUsage(cachedOnly === true)
  })
  ipcMain.handle('stats:summary', () => {
    return stats.getSummary()
  })
}
