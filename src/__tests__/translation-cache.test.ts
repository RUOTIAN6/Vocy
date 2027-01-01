import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearTranslationCache,
  formatBytes,
  getTranslationCacheBytes,
  mergeTranslationCache,
  readTranslationCache,
} from '@/services/translation-cache'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.get(key) ?? null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, value)
    },
  }
}

describe('translation-cache', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage())
  })

  it('支持按视频+轨道+模型增量写入与读取缓存', () => {
    const parts = {
      videoId: 'vid001',
      trackLang: 'en',
      targetLang: '简体中文',
      model: 'gpt-4o-mini',
    }
    mergeTranslationCache(parts, { c0: '你好' })
    mergeTranslationCache(parts, { c1: '世界' })

    expect(readTranslationCache(parts)).toEqual({
      c0: '你好',
      c1: '世界',
    })
    expect(getTranslationCacheBytes()).toBeGreaterThan(0)
  })

  it('清理缓存后字节数归零且不影响无关键值', () => {
    localStorage.setItem('unrelated_key', 'keep-me')
    mergeTranslationCache(
      { videoId: 'v2', trackLang: 'en', targetLang: '简体中文', model: 'm1' },
      { a: '测试' },
    )

    expect(clearTranslationCache()).toBe(1)
    expect(getTranslationCacheBytes()).toBe(0)
    expect(localStorage.getItem('unrelated_key')).toBe('keep-me')
  })

  it('正确格式化字节大小', () => {
    expect(formatBytes(0)).toBe('0 KB')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB')
  })
})
