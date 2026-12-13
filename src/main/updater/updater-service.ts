import type { BrowserWindow } from 'electron'
import type {
  LinuxPackageInstallInstructions,
  UpdateCheckOptions,
  UpdateStatus
} from '../../shared/updater/update-status-types'
import type {
  RemoteServerUpdateInstallOptions,
  RemoteServerUpdateInstallResult,
  RemoteServerUpdaterSnapshot,
  RemoteServerUpdateSupport
} from '../../shared/remote-runtime/host-catalog/remote-server-update'
import type { ReleaseBuild, ReleaseChannel } from '../../shared/updater/release-channel'
import type { ReleaseBuildListOptions } from './releases/updater-release-build-cache'
import { UpdaterSetup, type UpdaterSetupOptions } from './lifecycle/updater-setup'
import type { UpdateInstallMode } from './lifecycle/updater-state'
import { setDesktopReportUpdateStatus } from '../orca-profiles/cloud-auth/desktop-client-report'
import { registerUpdaterService } from './updater-service-slot'

const updater = new UpdaterSetup()
// Personal fork builds sync via git; never let official stablyai/orca installers overwrite them.
const DISABLE_IN_APP_AUTO_UPDATE = true
let statusWindowGetter: () => BrowserWindow | null = () => null
let disabledUpdateStatus: UpdateStatus = { state: 'idle' }

setDesktopReportUpdateStatus(() => getUpdateStatus())
registerUpdaterService({
  getUpdateStatus,
  isQuittingForUpdate,
  isNativeUpdateInstallUnderWay,
  applyTeamPolicyBeforeQuit,
  applyAutomaticUpdatesSetting
})

export function resolveUpdateInstallMode(isServeMode: boolean): UpdateInstallMode {
  return updater.resolveUpdateInstallMode(isServeMode)
}

export function getUpdateStatus(): UpdateStatus {
  return DISABLE_IN_APP_AUTO_UPDATE ? disabledUpdateStatus : updater.getUpdateStatus()
}

export function getRemoteServerUpdateSupport(): RemoteServerUpdateSupport {
  return updater.getRemoteServerUpdateSupport()
}

export function getRemoteServerUpdaterSnapshot(runtimeId: string): RemoteServerUpdaterSnapshot {
  return updater.getRemoteServerUpdaterSnapshot(runtimeId)
}

export function checkForRemoteServerUpdate(
  runtimeId: string,
  options?: UpdateCheckOptions
): RemoteServerUpdaterSnapshot {
  return updater.checkForRemoteServerUpdate(runtimeId, options)
}

export function downloadRemoteServerUpdate(runtimeId: string): RemoteServerUpdaterSnapshot {
  return updater.downloadRemoteServerUpdate(runtimeId)
}

export function installRemoteServerUpdate(
  runtimeId: string,
  options?: RemoteServerUpdateInstallOptions
): RemoteServerUpdateInstallResult {
  return updater.installRemoteServerUpdate(runtimeId, options)
}

export function checkForUpdates(): void {
  if (DISABLE_IN_APP_AUTO_UPDATE) {
    return
  }
  updater.checkForUpdates()
}

export function checkForUpdatesFromMenu(options?: UpdateCheckOptions): void {
  if (DISABLE_IN_APP_AUTO_UPDATE) {
    disabledUpdateStatus = { state: 'not-available', userInitiated: true }
    const win = statusWindowGetter()
    if (win && !win.isDestroyed()) {
      win.webContents.send('updater:status', disabledUpdateStatus)
    }
    return
  }
  updater.checkForUpdatesFromMenu(options)
}

export function applyAutomaticUpdatesSetting(): void {
  if (DISABLE_IN_APP_AUTO_UPDATE) {
    return
  }
  updater.applyAutomaticUpdatesSetting()
}

export function downloadUpdate(): void {
  if (DISABLE_IN_APP_AUTO_UPDATE) {
    return
  }
  updater.downloadUpdate()
}

export function quitAndInstall(): void {
  if (DISABLE_IN_APP_AUTO_UPDATE) {
    return
  }
  updater.quitAndInstall('manual')
}

export function snoozeRequiredUpdate(): Promise<void> {
  if (DISABLE_IN_APP_AUTO_UPDATE) {
    return Promise.resolve()
  }
  return updater.snoozeRequiredUpdate()
}

export function isQuittingForUpdate(): boolean {
  return DISABLE_IN_APP_AUTO_UPDATE ? false : updater.isQuittingForUpdate()
}

export function isNativeUpdateInstallUnderWay(): boolean {
  return DISABLE_IN_APP_AUTO_UPDATE ? false : updater.isNativeUpdateInstallUnderWay()
}

export function applyTeamPolicyBeforeQuit(): void {
  if (DISABLE_IN_APP_AUTO_UPDATE) {
    return
  }
  updater.applyTeamPolicyBeforeQuit()
}

export async function getLinuxPackageInstallInstructions(): Promise<LinuxPackageInstallInstructions> {
  return updater.getLinuxPackageInstallInstructions()
}

export async function showLinuxPackage(): Promise<void> {
  return updater.showLinuxPackage()
}

export async function listAvailableReleaseBuilds(
  channel: ReleaseChannel,
  options?: ReleaseBuildListOptions
): Promise<ReleaseBuild[]> {
  if (DISABLE_IN_APP_AUTO_UPDATE) {
    return []
  }
  return updater.listAvailableReleaseBuilds(channel, options)
}

export function dismissNudge(): void {
  if (DISABLE_IN_APP_AUTO_UPDATE) {
    return
  }
  updater.dismissNudge()
}

export function dismissAvailableUpdate(): void {
  if (DISABLE_IN_APP_AUTO_UPDATE) {
    return
  }
  updater.dismissAvailableUpdate()
}

export function setupAutoUpdater(
  mainWindow: BrowserWindow | null,
  opts?: UpdaterSetupOptions
): void {
  if (DISABLE_IN_APP_AUTO_UPDATE) {
    statusWindowGetter = opts?.getMainWindow ?? (mainWindow ? () => mainWindow : statusWindowGetter)
    return
  }
  updater.setupAutoUpdater(mainWindow, opts)
}
