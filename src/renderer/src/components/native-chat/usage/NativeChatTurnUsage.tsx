import { useMemo, type ReactNode } from 'react'
import { Database } from 'lucide-react'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { useTranslate, useIntlLocale } from '@/i18n/use-translate'
import type { NativeChatTurnStatus } from '../../../../../shared/native-chat/transcript/turns/native-chat-turn-status'
import { responseUsage } from './turn-usage'
import { TurnCost } from './TurnCost'

function compactTokens(amount: number): string {
  if (amount < 1000) {
    return String(amount)
  }
  const millions = amount >= 999950
  return String(Number((amount / (millions ? 1000000 : 1000)).toFixed(1))) + (millions ? 'M' : 'K')
}

function UsageRow({
  label,
  value,
  ariaLabel
}: {
  label: string
  value: ReactNode
  ariaLabel?: string
}) {
  return (
    <div aria-label={ariaLabel} className="flex min-h-6 items-baseline justify-between gap-2">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{value}</dd>
    </div>
  )
}

export function NativeChatTurnUsage({
  status,
  words,
  agentName
}: {
  status: NativeChatTurnStatus
  words: string
  agentName?: string
}) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const usage = useMemo(() => responseUsage(status, words), [status, words])
  if (!usage) {
    return null
  }
  const { total, output, speed, estimated } = usage
  const cache = status.turnTokens?.cachedTokens
  const input = total - output
  const hasCache = cache !== undefined && cache <= input
  const hit =
    hasCache && input > 0
      ? (cache / input).toLocaleString(locale, {
          style: 'percent',
          minimumFractionDigits: 1,
          maximumFractionDigits: 1
        })
      : '—'
  const savedModel = status.turnTokens?.model ?? status.model
  const modelNames = status.turnTokens?.models?.length
    ? [
        ...new Set(
          status.turnTokens.models.map((slice) => slice.model ?? savedModel).filter(Boolean)
        )
      ]
    : savedModel
      ? [savedModel]
      : []
  const modelText = modelNames.join(', ')
  const model = modelText.includes('/')
    ? modelText
    : [agentName, modelText].filter(Boolean).join(' / ') || '—'
  const subagent =
    status.turnTokens?.subagent && status.turnTokens.subagent.totalTokens > 0
      ? status.turnTokens.subagent
      : undefined
  const title = t('turnUsage.title', 'Turn usage')
  const format = (amount: number | string) =>
    `${typeof amount === 'number' ? amount.toLocaleString(locale) : amount} tok`
  const prefix = estimated ? '≈ ' : ''
  const rate =
    speed === null
      ? '—'
      : `${prefix}${speed < 0.1 ? '<0.1' : speed.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} tokens/s`
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-native-chat-turn-usage
          className="inline-flex h-7 min-w-0 items-center gap-1 rounded-md px-2 text-xs whitespace-nowrap text-chat-foreground-faint tabular-nums hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-secondary data-[state=open]:text-secondary-foreground"
        >
          <Database aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">
            {t('turnUsage.label', 'Usage')} {prefix}
            {format(compactTokens(total))}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={title}
        data-native-chat-usage-details
        side="top"
        sideOffset={8}
        align="start"
        collisionPadding={12}
        tone="panel"
        className="w-80 max-w-[calc(100vw-1.5rem)]"
      >
        <div className="px-3.5 py-3 text-xs leading-5 tabular-nums">
          <div className="mb-2 flex items-center gap-1 border-b border-border pb-2 font-semibold">
            <Database aria-hidden className="size-3.5" />
            {title}
            <span className="ml-auto">
              {prefix}
              {format(total)}
            </span>
          </div>
          <dl>
            <UsageRow label={t('turnUsage.model', 'Provider / Model')} value={model} />
            <UsageRow label={t('turnUsage.hit', 'Cache hit')} value={hit} />
            <UsageRow
              label={t('turnUsage.fresh', 'Uncached input')}
              value={hasCache ? format(input - cache) : '—'}
            />
            <UsageRow
              label={t('turnUsage.read', 'Cached input')}
              value={hasCache ? format(cache) : '—'}
            />
            <UsageRow
              label={
                estimated
                  ? t('turnUsage.estimated', 'Estimated output')
                  : t('turnUsage.output', 'Output')
              }
              value={prefix + format(output)}
            />
            {subagent && (
              <UsageRow
                label={
                  subagent.count && subagent.count > 0
                    ? t('turnUsage.subagentsCount', 'Subagents ({{count}})', {
                        count: subagent.count
                      })
                    : t('turnUsage.subagents', 'Subagents')
                }
                value={format(subagent.totalTokens)}
              />
            )}
            <UsageRow
              label={t('turnUsage.speed', 'Average speed')}
              value={rate}
              ariaLabel={t(
                'turnUsage.average',
                'Output tokens per second over the entire turn, including tool calls.'
              )}
            />
            <UsageRow
              label={t('turnUsage.cost', 'Cost')}
              value={<TurnCost status={status} agentName={agentName} />}
            />
          </dl>
          {estimated && (
            <p className="mt-1 text-muted-foreground">
              {t('turnUsage.note', 'Estimated from the visible reply only.')}
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
