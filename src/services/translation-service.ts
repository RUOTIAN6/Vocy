import type {
  ApiConfig,
  ApiTestResult,
  BatchTranslationOptions,
  SubtitleCue,
} from '@/types/subtitle'
import { buildChatCompletionsUrl, buildModelsUrl } from './url-validator'
import { requestLlmJson } from './llm-http'

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string
    }
  }>
  error?: {
    message?: string
  }
}

/**
 * 按当前播放句为中心重排批次顺序
 * NOTE: 长视频可能包含数百句台词，优先翻译当前观看位置附近的片段能让用户在 1-2 秒内看到译文。
 */
export function buildPrioritizedBatches(
  cues: SubtitleCue[],
  priorityIndex: number,
  batchSize: number,
): SubtitleCue[][] {
  if (cues.length === 0) return []
  const safeSize = Math.max(1, batchSize)
  const clampedIdx = Math.max(0, Math.min(cues.length - 1, priorityIndex))

  const allBatches: SubtitleCue[][] = []
  for (let i = 0; i < cues.length; i += safeSize) {
    allBatches.push(cues.slice(i, i + safeSize))
  }

  const centerBatchIdx = Math.floor(clampedIdx / safeSize)
  const ordered: SubtitleCue[][] = []
  const visited = new Set<number>()

  const pushIfValid = (idx: number): void => {
    if (idx >= 0 && idx < allBatches.length && !visited.has(idx)) {
      visited.add(idx)
      ordered.push(allBatches[idx])
    }
  }

  pushIfValid(centerBatchIdx)
  for (let offset = 1; offset < allBatches.length; offset += 1) {
    pushIfValid(centerBatchIdx + offset)
    pushIfValid(centerBatchIdx - offset)
  }
  return ordered
}

/**
 * 容错解析大模型返回的编号 JSON 映射（兼容 ```json 包裹或多余解释文字）
 */
export function parseBatchTranslationContent(
  rawContent: string,
  batch: SubtitleCue[],
): Record<string, string> {
  const result: Record<string, string> = {}
  if (!rawContent.trim()) return result

  const fencedMatch = rawContent.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = (fencedMatch ? fencedMatch[1] : rawContent).trim()

  const jsonObjectMatch = candidate.match(/\{[\s\S]*\}/)
  if (!jsonObjectMatch) return result

  try {
    const parsed = JSON.parse(jsonObjectMatch[0]) as Record<string, unknown>
    batch.forEach((cue, index) => {
      const value = parsed[String(index)] ?? parsed[cue.id]
      if (typeof value === 'string' && value.trim()) {
        result[cue.id] = value.trim()
      }
    })
  } catch {
    return {}
  }

  return result
}

async function requestChatCompletion(
  apiConfig: ApiConfig,
  messages: Array<{ role: 'system' | 'user'; content: string }>,
  signal?: AbortSignal,
): Promise<string> {
  const endpoint = buildChatCompletionsUrl(apiConfig.baseUrl)
  const trimmedKey = apiConfig.apiKey.trim()
  const trimmedModel = apiConfig.model.trim()

  if (!trimmedKey) {
    throw new Error('请先填写 API Key')
  }
  if (!trimmedModel) {
    throw new Error('请先填写 Model 名称')
  }

  const response = await requestLlmJson({
    url: endpoint,
    method: 'POST',
    apiKey: trimmedKey,
    signal,
    body: {
      model: trimmedModel,
      temperature: 0.2,
      messages,
    },
  })

  if (!response.ok) {
    let errorDetail = `HTTP ${response.status}`
    const errJson = response.data as ChatCompletionResponse | null
    if (errJson?.error?.message) {
      errorDetail = `${errorDetail}：${errJson.error.message}`
    }
    throw new Error(`接口请求失败（${errorDetail}）`)
  }

  const data = (response.data ?? {}) as ChatCompletionResponse
  return data.choices?.[0]?.message?.content ?? ''
}

/**
 * 拉取自定义 OpenAI 兼容服务商提供的可用模型列表
 * 兼容标准 OpenAI `{ data: [{ id }] }`、`{ models: [{ id | name }] }` 以及裸数组返回格式。
 */
export async function fetchAvailableModels(
  config: Pick<ApiConfig, 'baseUrl' | 'apiKey'>,
  signal?: AbortSignal,
): Promise<string[]> {
  const endpoint = buildModelsUrl(config.baseUrl)
  const trimmedKey = config.apiKey.trim()

  if (!trimmedKey) {
    throw new Error('请先填写 API Key 再获取模型列表')
  }

  const response = await requestLlmJson({
    url: endpoint,
    method: 'GET',
    apiKey: trimmedKey,
    signal,
  })

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(`鉴权失败（HTTP ${response.status}），请检查 API Key 是否有效`)
    }
    if (response.status === 404) {
      throw new Error('该接口未提供 /models 列表（HTTP 404），可切换为手动输入模型名')
    }
    let errorDetail = `HTTP ${response.status}`
    const errJson = response.data as ChatCompletionResponse | null
    if (errJson?.error?.message) {
      errorDetail = `${errorDetail}：${errJson.error.message}`
    }
    throw new Error(`获取模型失败（${errorDetail}）`)
  }

  const payload = response.data
  const rawIds: string[] = []

  const extractItemId = (item: unknown): string | null => {
    if (typeof item === 'string') return item.trim() || null
    if (item && typeof item === 'object') {
      const obj = item as { id?: unknown; name?: unknown }
      if (typeof obj.id === 'string' && obj.id.trim()) return obj.id.trim()
      if (typeof obj.name === 'string' && obj.name.trim()) return obj.name.trim()
    }
    return null
  }

  if (Array.isArray(payload)) {
    payload.forEach((item) => {
      const id = extractItemId(item)
      if (id) rawIds.push(id)
    })
  } else if (payload && typeof payload === 'object') {
    const obj = payload as { data?: unknown; models?: unknown }
    const list = Array.isArray(obj.data)
      ? obj.data
      : Array.isArray(obj.models)
        ? obj.models
        : []
    list.forEach((item) => {
      const id = extractItemId(item)
      if (id) rawIds.push(id)
    })
  }

  const uniqueSorted = Array.from(new Set(rawIds)).sort((a, b) => a.localeCompare(b))
  if (uniqueSorted.length === 0) {
    throw new Error('接口返回成功但未找到可用模型，请切换为手动输入')
  }
  return uniqueSorted
}

/**
 * 测试自定义 OpenAI 兼容大模型 API 连通性并测量真实往返延迟
 */
export async function testApiConnection(apiConfig: ApiConfig): Promise<ApiTestResult> {
  const startedAt = Date.now()
  try {
    await requestChatCompletion(apiConfig, [
      { role: 'system', content: 'You are a connectivity checker. Reply with OK only.' },
      { role: 'user', content: 'ping' },
    ])
    const latencyMs = Math.max(1, Date.now() - startedAt)
    return {
      ok: true,
      latencyMs,
      message: `已连通 · ${latencyMs}ms`,
    }
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt)
    const message = err instanceof Error ? err.message : '连接失败，请检查网络或配置'
    return {
      ok: false,
      latencyMs,
      message,
    }
  }
}

/**
 * 分批并发翻译字幕（优先当前播放进度附近批次）
 */
export async function translateSubtitlesInBatches(
  options: BatchTranslationOptions,
): Promise<Record<string, string>> {
  const {
    apiConfig,
    targetLanguage,
    cues,
    priorityIndex,
    batchSize = 15,
    concurrency = 2,
    signal,
    onBatchComplete,
  } = options

  const batches = buildPrioritizedBatches(cues, priorityIndex, batchSize)
  if (batches.length === 0) return {}

  const mergedTranslations: Record<string, string> = {}
  let nextBatchCursor = 0

  const worker = async (): Promise<void> => {
    while (nextBatchCursor < batches.length) {
      if (signal?.aborted) return
      const currentIdx = nextBatchCursor
      nextBatchCursor += 1
      const batch = batches[currentIdx]

      const numberedLines: Record<string, string> = {}
      batch.forEach((cue, idx) => {
        numberedLines[String(idx)] = cue.text
      })

      const systemPrompt = [
        `你是一名精准流畅的字幕翻译助手，请将 JSON 对象中每条英文字幕自然翻译为${targetLanguage}。`,
        '严格要求：只返回相同键名（0, 1, 2...）的合法 JSON 对象，不要添加任何解释、注释或多余文本。',
      ].join('\n')

      try {
        const content = await requestChatCompletion(
          apiConfig,
          [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: JSON.stringify(numberedLines) },
          ],
          signal,
        )
        const parsed = parseBatchTranslationContent(content, batch)
        if (Object.keys(parsed).length > 0) {
          Object.assign(mergedTranslations, parsed)
          onBatchComplete?.(parsed)
        }
      } catch (err) {
        if (signal?.aborted) return
        throw err
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, batches.length) }, () => worker())
  await Promise.all(workers)
  return mergedTranslations
}
