import { Capacitor, CapacitorHttp } from '@capacitor/core'

export interface LlmHttpRequest {
  url: string
  method: 'GET' | 'POST'
  apiKey: string
  body?: Record<string, unknown>
  signal?: AbortSignal
}

export interface LlmHttpResponse {
  ok: boolean
  status: number
  data: unknown
  rawText: string
}

const LOCAL_PROXY_PATH = '/api/llm-proxy'

function isViteLocalDev(): boolean {
  // NOTE: 仅在浏览器本地 dev/preview 运行时走同源 Vite 代理；Vitest 单测环境直走 global.fetch 便于 stub。
  if (typeof window === 'undefined' || !import.meta.env) return false
  if (import.meta.env.MODE === 'test') return false
  return Boolean(import.meta.env.DEV)
}

function parseJsonSafely(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/**
 * 统一大模型 API 请求客户端（彻底解决第三方中转站无 CORS / OPTIONS 403 问题）
 * - iPad 原生壳：使用 CapacitorHttp 走 iOS URLSession，天然不受 WKWebView CORS 限制
 * - 本地开发预览：走同源 Vite `/api/llm-proxy` 代理转发，避开浏览器预检 403
 * - 单元测试 / 普通 Web：使用标准 fetch
 */
export async function requestLlmJson(req: LlmHttpRequest): Promise<LlmHttpResponse> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${req.apiKey.trim()}`,
  }
  if (req.method === 'POST') {
    headers['Content-Type'] = 'application/json'
  }

  // 1) iPadOS 原生环境：走原生 URLSession，无跨域限制
  if (Capacitor.isNativePlatform()) {
    const resp = await CapacitorHttp.request({
      url: req.url,
      method: req.method,
      headers,
      data: req.body,
      connectTimeout: 20000,
      readTimeout: 60000,
    })

    const rawText = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data ?? '')
    const parsedData = typeof resp.data === 'string' ? parseJsonSafely(resp.data) : resp.data
    return {
      ok: resp.status >= 200 && resp.status < 300,
      status: resp.status,
      data: parsedData,
      rawText,
    }
  }

  // 2) 本地开发预览：走 Vite 同源代理，彻底绕开中转站缺少 CORS / OPTIONS 403
  const useProxy = isViteLocalDev()
  const fetchUrl = useProxy ? LOCAL_PROXY_PATH : req.url
  const fetchHeaders: Record<string, string> = useProxy
    ? { ...headers, 'X-Target-URL': req.url }
    : headers

  let response: Response
  try {
    response = await fetch(fetchUrl, {
      method: req.method,
      signal: req.signal,
      headers: fetchHeaders,
      body: req.body ? JSON.stringify(req.body) : undefined,
    })
  } catch (err) {
    if (req.signal?.aborted) {
      throw err
    }
    throw new Error(
      '网络或浏览器跨域（CORS）被拦截：该中转站可能未允许浏览器跨域访问，请确认代理已开启或在 iPad 原生端测试。',
    )
  }

  // 兼容单元测试 mock 仅提供 json() 未提供 text() 的情况
  if (typeof response.text === 'function') {
    const rawText = await response.text()
    return {
      ok: response.ok,
      status: response.status,
      data: parseJsonSafely(rawText),
      rawText,
    }
  }

  const data = typeof response.json === 'function' ? await response.json().catch(() => null) : null
  return {
    ok: response.ok,
    status: response.status,
    data,
    rawText: '',
  }
}
