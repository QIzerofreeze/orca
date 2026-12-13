import type React from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { AiVaultScope } from '../../../../../../shared/ai-vault/contracts/ai-vault-types'
import {
  aiVaultWorktreeCompactPath,
  type AiVaultSessionWorktreeInfo
} from '../../../../../../shared/ai-vault/session-display/ai-vault-session-worktree'
import {
  aiVaultWorktreeStatusLabel,
  shouldShowAiVaultWorktreeStatusBadge
} from './ai-vault-session-worktree-affordances'

export function WorktreeMetadataLines({
  worktreeInfo,
  vaultScope
}: {
  worktreeInfo: AiVaultSessionWorktreeInfo
  vaultScope: AiVaultScope
}): React.JSX.Element {
  const t = useTranslate()
  const compactPath = aiVaultWorktreeCompactPath(worktreeInfo.path)
  const pathLine =
    compactPath && compactPath !== worktreeInfo.label ? compactPath : worktreeInfo.path
  const showPathLine = Boolean(pathLine) && pathLine !== worktreeInfo.label

  return (
    <div className="grid min-w-0 gap-1 text-2xs leading-4">
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
        {shouldShowAiVaultWorktreeStatusBadge(worktreeInfo.status, {
          vaultScope
        }) ? (
          <>
            <span className="shrink-0 text-3xs font-medium uppercase tracking-[0.04em] text-muted-foreground">
              {aiVaultWorktreeStatusLabel(worktreeInfo.status, worktreeInfo.worktreeId, t)}
            </span>
            <span className="shrink-0 text-muted-foreground/45">·</span>
          </>
        ) : null}
        <span className="min-w-0 text-xs font-medium leading-4 text-foreground">
          {worktreeInfo.label}
        </span>
      </div>
      {showPathLine ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="min-w-0 truncate font-mono text-2xs leading-4 text-muted-foreground">
              {pathLine}
            </div>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4} className="max-w-sm break-all">
            <span className="font-mono">{worktreeInfo.path}</span>
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  )
}
