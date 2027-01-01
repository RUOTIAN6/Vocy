const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'youtu.be',
])

export type SearchOrUrlAction =
  | { type: 'video'; videoId: string; url: string }
  | { type: 'youtube-url'; url: string }
  | { type: 'search'; query: string; searchUrl: string }

/**
 * 校验外部输入 URL 是否为安全的 HTTP/HTTPS 协议
 * NOTE: 明确拒绝 javascript: / data: / file: 等危险协议，防止 WebView 导航注入。
 */
export function normalizeSafeHttpUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim()
  if (!trimmed) return null

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    return parsed.toString()
  } catch {
    return null
  }
}

/**
 * 判断输入字符串是否为合法的 YouTube 站内 URL
 * 严格匹配官方域名白名单，拒绝伪造域名（如 notyoutube.com）及危险协议。
 */
export function isYouTubeUrl(rawInput: string): boolean {
  const trimmed = rawInput.trim()
  if (!trimmed) return false
  // 排除不含点号的普通单词或带空格的搜索词
  if (/\s/.test(trimmed) || !trimmed.includes('.')) return false

  const safeUrl = normalizeSafeHttpUrl(trimmed)
  if (!safeUrl) return false

  try {
    const parsed = new URL(safeUrl)
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
    return YOUTUBE_HOSTS.has(host)
  } catch {
    return false
  }
}

/**
 * 从任意 YouTube 链接中提取 11 位视频 ID
 * 支持：youtube.com/watch?v=...、youtu.be/...、shorts/...、embed/...、live/...、m.youtube.com
 */
export function extractYouTubeVideoId(rawInput: string): string | null {
  const trimmed = rawInput.trim()
  if (!trimmed) return null

  if (YOUTUBE_ID_PATTERN.test(trimmed)) {
    return trimmed
  }

  if (!isYouTubeUrl(trimmed)) return null

  const safeUrl = normalizeSafeHttpUrl(trimmed)
  if (!safeUrl) return null

  try {
    const parsed = new URL(safeUrl)
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '')

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] ?? ''
      return YOUTUBE_ID_PATTERN.test(id) ? id : null
    }

    const watchId = parsed.searchParams.get('v') ?? ''
    if (YOUTUBE_ID_PATTERN.test(watchId)) {
      return watchId
    }

    const pathMatch = parsed.pathname.match(/^\/(shorts|embed|live)\/([A-Za-z0-9_-]{11})/)
    if (pathMatch && pathMatch[2]) {
      return pathMatch[2]
    }
    return null
  } catch {
    return null
  }
}

/**
 * 识别顶栏搜索框输入意图：
 * - YouTube 视频链接 -> 直接进入播放/学习页
 * - 其他 YouTube 站内链接（频道/播放列表/订阅页等） -> 站内跳转
 * - 普通关键词（即使恰好 11 位英文如 `programming`） -> 发起站内搜索
 */
export function classifySearchOrUrlInput(rawInput: string): SearchOrUrlAction | null {
  const trimmed = rawInput.trim()
  if (!trimmed) return null

  if (isYouTubeUrl(trimmed)) {
    const safeUrl = normalizeSafeHttpUrl(trimmed)
    if (safeUrl) {
      const videoId = extractYouTubeVideoId(safeUrl)
      if (videoId) {
        return {
          type: 'video',
          videoId,
          url: `https://www.youtube.com/watch?v=${videoId}`,
        }
      }
      return {
        type: 'youtube-url',
        url: safeUrl,
      }
    }
  }

  return {
    type: 'search',
    query: trimmed,
    searchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(trimmed)}`,
  }
}

/**
 * 规范化 OpenAI 兼容接口的 Base URL 并拼接 `/chat/completions`
 */
export function buildChatCompletionsUrl(rawBaseUrl: string): string {
  const safeUrl = normalizeSafeHttpUrl(rawBaseUrl)
  if (!safeUrl) {
    throw new Error('Base URL 格式无效，请输入以 https:// 或 http:// 开头的地址')
  }

  const cleaned = safeUrl.replace(/\/+$/, '')
  if (cleaned.endsWith('/chat/completions')) {
    return cleaned
  }
  if (cleaned.endsWith('/models')) {
    return cleaned.replace(/\/models$/, '/chat/completions')
  }
  if (/\/v\d+$/i.test(cleaned)) {
    return `${cleaned}/chat/completions`
  }
  return `${cleaned}/v1/chat/completions`
}

/**
 * 规范化 OpenAI 兼容接口的 Base URL 并拼接 `/models`
 * 支持：.../v1、.../v1/、无版本后缀、.../chat/completions、.../models
 */
export function buildModelsUrl(rawBaseUrl: string): string {
  const safeUrl = normalizeSafeHttpUrl(rawBaseUrl)
  if (!safeUrl) {
    throw new Error('Base URL 格式无效，请输入以 https:// 或 http:// 开头的地址')
  }

  const cleaned = safeUrl.replace(/\/+$/, '')
  if (cleaned.endsWith('/models')) {
    return cleaned
  }
  if (cleaned.endsWith('/chat/completions')) {
    return cleaned.replace(/\/chat\/completions$/, '/models')
  }
  if (/\/v\d+$/i.test(cleaned)) {
    return `${cleaned}/models`
  }
  return `${cleaned}/v1/models`
}

/**
 * 将秒数格式化为 mm:ss 或 hh:mm:ss
 */
export function formatTimestamp(seconds: number, includeHoursAlways = false): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const hrs = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const pad = (n: number): string => String(n).padStart(2, '0')
  if (hrs > 0 || includeHoursAlways) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
  }
  return `${pad(mins)}:${pad(secs)}`
}
