const CACHE_PREFIX = 'ytlearn_trans_cache_v1::'

interface CacheEntry {
  updatedAt: number
  translations: Record<string, string>
}

export interface CacheKeyParts {
  videoId: string
  trackLang: string
  targetLang: string
  model: string
}

function getStorage(): Storage | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage
}

export function buildCacheKey(parts: CacheKeyParts): string {
  const modelKey = parts.model.trim().toLowerCase() || 'default'
  return `${CACHE_PREFIX}${parts.videoId}::${parts.trackLang}::${parts.targetLang}::${modelKey}`
}

/**
 * 读取指定视频和模型的本地翻译缓存
 */
export function readTranslationCache(parts: CacheKeyParts): Record<string, string> {
  const storage = getStorage()
  if (!storage) return {}

  try {
    const raw = storage.getItem(buildCacheKey(parts))
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Partial<CacheEntry>
    if (parsed && parsed.translations && typeof parsed.translations === 'object') {
      return parsed.translations
    }
    return {}
  } catch {
    return {}
  }
}

/**
 * 将新翻译完成的句子增量合并写入本地缓存，避免重复消耗 Token
 */
export function mergeTranslationCache(
  parts: CacheKeyParts,
  incoming: Record<string, string>,
): void {
  const storage = getStorage()
  if (!storage) return
  if (Object.keys(incoming).length === 0) return

  const key = buildCacheKey(parts)
  const existing = readTranslationCache(parts)
  const payload: CacheEntry = {
    updatedAt: Date.now(),
    translations: {
      ...existing,
      ...incoming,
    },
  }

  try {
    storage.setItem(key, JSON.stringify(payload))
  } catch {
    // 若触发存储配额上限，静默跳过以免阻断当前播放
  }
}

/**
 * 估算全部翻译缓存的字节大小（UTF-16 字符近似按 UTF-8 Blob 计算）
 */
export function getTranslationCacheBytes(): number {
  const storage = getStorage()
  if (!storage) return 0

  let totalBytes = 0
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (!key || !key.startsWith(CACHE_PREFIX)) continue
    const value = storage.getItem(key) ?? ''
    totalBytes += (key.length + value.length) * 2
  }
  return totalBytes
}

/**
 * 格式化缓存字节数为可读字符串
 */
export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB'
  const kb = bytes / 1024
  if (kb < 1024) {
    return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`
  }
  return `${(kb / 1024).toFixed(1)} MB`
}

/**
 * 一键清理所有本地字幕翻译缓存
 */
export function clearTranslationCache(): number {
  const storage = getStorage()
  if (!storage) return 0

  const keysToDelete: string[] = []
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (key && key.startsWith(CACHE_PREFIX)) {
      keysToDelete.push(key)
    }
  }
  keysToDelete.forEach((key) => storage.removeItem(key))
  return keysToDelete.length
}
