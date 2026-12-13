import { create } from 'zustand'
import type { LocalReport } from '../../../../../shared/diagnostics/local-usage'

const freshMs = 60_000
function fresh(report: LocalReport) {
  const now = Date.now()
  return (
    !report.failed &&
    now >= report.readAt &&
    now - report.readAt < freshMs &&
    new Date(now).getHours() === new Date(report.readAt).getHours()
  )
}

type ReportState = {
  report: LocalReport | null
  loading: boolean
  failed: boolean
  refresh: (force?: boolean) => Promise<void>
}

export const useLocalReport = create<ReportState>((set, get) => ({
  report: null,
  loading: false,
  failed: false,
  async refresh(force = false) {
    const { report, loading, failed } = get()
    if (loading || (!force && !failed && report && fresh(report))) {
      return
    }
    set({ loading: true, failed: false })
    const api = window.api.stats
    if (!report && !force) {
      const saved = await api.getCachedLocalUsage?.().catch(() => null)
      if (saved) {
        const ready = fresh(saved)
        set({ report: saved, loading: !ready })
        if (ready) {
          return
        }
      }
    }
    const next = await api.scanLocalUsage?.().catch(() => null)
    if (next) {
      set({ report: next, loading: false })
    } else {
      set({ failed: true, loading: false })
    }
  }
}))
