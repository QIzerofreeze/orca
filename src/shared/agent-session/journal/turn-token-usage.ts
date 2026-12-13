/** Per-model slice of a turn's spend when multiple models (e.g. main + subagents) participate. */
export type TurnModelTokenUsage = {
  /** Omitted for slices that inherit the turn/session's primary model. */
  model?: string
  totalTokens: number
  outputTokens: number
  cachedTokens?: number
  cacheWriteTokens?: number
  hourWriteTokens?: number
  calls?: number
}

/** Portion of a turn's spend contributed by subagents (already included in top-level totals). */
export type TurnSubagentTokenUsage = {
  totalTokens: number
  outputTokens: number
  cachedTokens?: number
  cacheWriteTokens?: number
  count?: number
}

/** Spend for a whole turn, independent of context-window occupancy. */
export type TurnTokenUsage = {
  totalTokens: number
  outputTokens: number
  cachedTokens?: number
  cacheWriteTokens?: number
  hourWriteTokens?: number
  calls?: number
  speed?: string
  model?: string
  subagent?: TurnSubagentTokenUsage
  models?: TurnModelTokenUsage[]
}

export type SubagentTurnUsageSlice = {
  id: string
  totalTokens: number
  outputTokens: number
  cachedTokens?: number
  cacheWriteTokens?: number
  hourWriteTokens?: number
  calls?: number
  model?: string
}

const MAX_TURN_MODEL_SLICES = 32

function validModel(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() && value.length <= 256 ? value.trim() : undefined
}

function safeNonNegativeInt(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

export function turnTokenUsage(
  totalTokens: unknown,
  outputTokens: unknown,
  cachedTokens?: unknown,
  model?: unknown
): TurnTokenUsage | undefined {
  if (
    typeof totalTokens !== 'number' ||
    !Number.isSafeInteger(totalTokens) ||
    totalTokens <= 0 ||
    typeof outputTokens !== 'number' ||
    !Number.isSafeInteger(outputTokens) ||
    outputTokens < 0 ||
    outputTokens > totalTokens
  ) {
    return undefined
  }
  const cached = safeNonNegativeInt(cachedTokens)
  const normalizedModel = validModel(model)
  return {
    totalTokens,
    outputTokens,
    ...(cached !== undefined && cached <= totalTokens - outputTokens
      ? { cachedTokens: cached }
      : {}),
    ...(normalizedModel ? { model: normalizedModel } : {})
  }
}

type UsageBucket = {
  model?: string
  totalTokens: number
  outputTokens: number
  cachedTokens?: number
  cacheWriteTokens?: number
  hourWriteTokens?: number
  calls: number
}

function addBucket(target: UsageBucket, incoming: UsageBucket): void {
  target.totalTokens += incoming.totalTokens
  target.outputTokens += incoming.outputTokens
  target.calls += incoming.calls
  if (target.cachedTokens !== undefined && incoming.cachedTokens !== undefined) {
    target.cachedTokens += incoming.cachedTokens
  } else {
    target.cachedTokens = undefined
  }
  if (incoming.cacheWriteTokens !== undefined && incoming.cacheWriteTokens > 0) {
    target.cacheWriteTokens = (target.cacheWriteTokens ?? 0) + incoming.cacheWriteTokens
  }
  if (incoming.hourWriteTokens !== undefined && incoming.hourWriteTokens > 0) {
    target.hourWriteTokens = (target.hourWriteTokens ?? 0) + incoming.hourWriteTokens
  }
}

function toModelSlice(bucket: UsageBucket): TurnModelTokenUsage {
  const input = bucket.totalTokens - bucket.outputTokens
  const cached =
    bucket.cachedTokens !== undefined && bucket.cachedTokens <= input
      ? bucket.cachedTokens
      : undefined
  const maxWrite = input - (cached ?? 0)
  const write =
    bucket.cacheWriteTokens !== undefined && bucket.cacheWriteTokens > 0
      ? Math.min(bucket.cacheWriteTokens, Math.max(0, maxWrite))
      : undefined
  const hour =
    write !== undefined && bucket.hourWriteTokens !== undefined && bucket.hourWriteTokens > 0
      ? Math.min(bucket.hourWriteTokens, write)
      : undefined
  return {
    ...(bucket.model ? { model: bucket.model } : {}),
    totalTokens: bucket.totalTokens,
    outputTokens: bucket.outputTokens,
    ...(cached !== undefined ? { cachedTokens: cached } : {}),
    ...(write !== undefined && write > 0 ? { cacheWriteTokens: write } : {}),
    ...(hour !== undefined && hour > 0 ? { hourWriteTokens: hour } : {}),
    ...(bucket.calls > 1 ? { calls: bucket.calls } : {})
  }
}

/** Combine main-turn spend with subagent slices into one turn total, preserving subagent and multi-model breakdowns. */
export function mergeSubagentTurnUsage(
  main: TurnTokenUsage | undefined,
  subagents: readonly SubagentTurnUsageSlice[],
  mainFallbackModel?: string
): TurnTokenUsage | undefined {
  const validSubs = subagents.filter(
    (slice) =>
      Number.isSafeInteger(slice.totalTokens) &&
      slice.totalTokens > 0 &&
      Number.isSafeInteger(slice.outputTokens) &&
      slice.outputTokens >= 0 &&
      slice.outputTokens <= slice.totalTokens
  )
  if (validSubs.length === 0) {
    return main
  }
  const primaryModel = validModel(main?.model ?? mainFallbackModel)
  let subTotal = 0
  let subOutput = 0
  let subCached: number | undefined = 0
  let subWrite = 0
  const subIds = new Set<string>()
  const byModel = new Map<string, UsageBucket>()

  const pushBucket = (bucket: UsageBucket): void => {
    const key = bucket.model ?? ''
    const existing = byModel.get(key)
    if (existing) {
      addBucket(existing, bucket)
    } else if (byModel.size < MAX_TURN_MODEL_SLICES) {
      byModel.set(key, { ...bucket })
    }
  }

  if (main) {
    pushBucket({
      model: primaryModel,
      totalTokens: main.totalTokens,
      outputTokens: main.outputTokens,
      cachedTokens: main.cachedTokens,
      cacheWriteTokens: main.cacheWriteTokens,
      hourWriteTokens: main.hourWriteTokens,
      calls: main.calls ?? 1
    })
  }

  for (const slice of validSubs) {
    subIds.add(slice.id)
    subTotal += slice.totalTokens
    subOutput += slice.outputTokens
    const sliceCached = safeNonNegativeInt(slice.cachedTokens)
    const sliceInput = slice.totalTokens - slice.outputTokens
    const validCached =
      sliceCached !== undefined && sliceCached <= sliceInput ? sliceCached : undefined
    if (subCached !== undefined && validCached !== undefined) {
      subCached += validCached
    } else {
      subCached = undefined
    }
    const sliceWrite = safeNonNegativeInt(slice.cacheWriteTokens) ?? 0
    subWrite += Math.min(sliceWrite, Math.max(0, sliceInput - (validCached ?? 0)))
    const sliceModel = validModel(slice.model) ?? primaryModel
    pushBucket({
      model: sliceModel,
      totalTokens: slice.totalTokens,
      outputTokens: slice.outputTokens,
      cachedTokens: validCached,
      cacheWriteTokens: sliceWrite > 0 ? sliceWrite : undefined,
      hourWriteTokens: safeNonNegativeInt(slice.hourWriteTokens),
      calls: slice.calls && slice.calls > 0 ? slice.calls : 1
    })
  }

  const totalTokens = (main?.totalTokens ?? 0) + subTotal
  const outputTokens = (main?.outputTokens ?? 0) + subOutput
  const combinedInput = totalTokens - outputTokens
  const cachedTokens =
    subCached !== undefined && (!main || main.cachedTokens !== undefined)
      ? Math.min((main?.cachedTokens ?? 0) + subCached, combinedInput)
      : undefined
  const totalWriteRaw = (main?.cacheWriteTokens ?? 0) + subWrite
  const cacheWriteTokens =
    totalWriteRaw > 0
      ? Math.min(totalWriteRaw, Math.max(0, combinedInput - (cachedTokens ?? 0)))
      : undefined
  const totalHourRaw =
    (main?.hourWriteTokens ?? 0) +
    validSubs.reduce((sum, slice) => sum + (safeNonNegativeInt(slice.hourWriteTokens) ?? 0), 0)
  const hourWriteTokens =
    cacheWriteTokens !== undefined && totalHourRaw > 0
      ? Math.min(totalHourRaw, cacheWriteTokens)
      : undefined
  const totalCalls =
    (main ? (main.calls ?? 1) : 0) +
    validSubs.reduce((sum, slice) => sum + (slice.calls && slice.calls > 0 ? slice.calls : 1), 0)

  const subagent: TurnSubagentTokenUsage = {
    totalTokens: subTotal,
    outputTokens: subOutput,
    ...(subCached !== undefined ? { cachedTokens: subCached } : {}),
    ...(subWrite > 0 ? { cacheWriteTokens: subWrite } : {}),
    ...(subIds.size > 0 ? { count: subIds.size } : {})
  }
  const models = byModel.size > 1 ? [...byModel.values()].map(toModelSlice) : undefined

  return {
    totalTokens,
    outputTokens,
    ...(cachedTokens !== undefined ? { cachedTokens } : {}),
    ...(cacheWriteTokens !== undefined && cacheWriteTokens > 0 ? { cacheWriteTokens } : {}),
    ...(hourWriteTokens !== undefined && hourWriteTokens > 0 ? { hourWriteTokens } : {}),
    ...(totalCalls > 1 ? { calls: totalCalls } : {}),
    ...(main?.speed ? { speed: main.speed } : {}),
    ...(primaryModel ? { model: primaryModel } : {}),
    subagent,
    ...(models ? { models } : {})
  }
}
