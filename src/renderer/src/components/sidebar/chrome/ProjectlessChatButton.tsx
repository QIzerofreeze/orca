import {
  hasProjectlessChats,
  leaveProjectlessChats
} from '@/components/floating-terminal/workspace/projectless-chat-view'
import { useState } from 'react'
import { ArrowLeft, Loader2, Plus, SquarePen } from 'lucide-react'
import { toast } from 'sonner'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME } from './sidebar-nav-controls'

function loadChatActions() {
  return import('./projectless-chat')
}

export function ProjectlessChatButton({ compact = false }: { compact?: boolean }) {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)
  const ready = useAppStore((s) => !!s.settings)
  const hasChats = useAppStore(hasProjectlessChats)
  const showing = useAppStore((s) => s.projectlessChatOpen)
  if (isWebClientLocation()) {
    return null
  }
  const label = t('projectlessChat.new', 'New chat')
  const backLabel = t('projectlessChat.back', 'Back to workspace')
  const open = () => {
    setBusy(true)
    void loadChatActions()
      .then((actions) => actions.startProjectlessChat())
      .catch(() =>
        toast.error(
          t('projectlessChat.failed', 'Could not open the chat. Check your local agent settings.')
        )
      )
      .finally(() => setBusy(false))
  }
  if (compact) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost-muted"
            disabled={!ready || busy}
            aria-label={label}
            onClick={open}
          >
            {busy ? (
              <Loader2 aria-hidden className="size-3.5 animate-spin motion-reduce:animate-none" />
            ) : (
              <Plus aria-hidden className="size-3.5" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {label}
        </TooltipContent>
      </Tooltip>
    )
  }
  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        data-testid="new-projectless-chat"
        disabled={!ready || busy}
        onClick={open}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium tracking-tight text-worktree-sidebar-foreground/60 transition-colors hover:bg-worktree-sidebar-foreground/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring disabled:opacity-60"
      >
        {busy ? (
          <Loader2
            aria-hidden
            className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
          />
        ) : (
          <SquarePen
            aria-hidden
            className={`size-4 shrink-0 ${SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME}`}
            strokeWidth={1.75}
          />
        )}
        <span className="truncate">{label}</span>
      </button>
      {hasChats && showing && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost-muted"
              disabled={!ready || busy}
              aria-label={backLabel}
              onClick={leaveProjectlessChats}
            >
              <ArrowLeft aria-hidden className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {backLabel}
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}
