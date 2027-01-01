import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildPrioritizedBatches,
  fetchAvailableModels,
  parseBatchTranslationContent,
  testApiConnection,
} from '@/services/translation-service'
import type { SubtitleCue } from '@/types/subtitle'

function makeCues(count: number): SubtitleCue[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `c_${idx}`,
    startTime: idx * 3,
    endTime: idx * 3 + 2.5,
    text: `Sentence ${idx}`,
  }))
}

describe('translation-service', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('优先从当前播放句所在批次向两侧展开', () => {
    const cues = makeCues(30)
    const batches = buildPrioritizedBatches(cues, 16, 10)
    expect(batches).toHaveLength(3)
    expect(batches[0][0].id).toBe('c_10')
    expect(batches[1][0].id).toBe('c_20')
    expect(batches[2][0].id).toBe('c_0')
  })

  it('能容错解析 Markdown 代码块包裹的 JSON 译文', () => {
    const batch = makeCues(2)
    const raw = '以下是翻译结果：\n```json\n{"0":"第一句","1":"第二句"}\n```'
    expect(parseBatchTranslationContent(raw, batch)).toEqual({
      c_0: '第一句',
      c_1: '第二句',
    })
  })

  it('测试连接在缺少 API Key 时返回友好中文错误', async () => {
    const result = await testApiConnection({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: '',
      model: 'gpt-4o-mini',
    })
    expect(result.ok).toBe(false)
    expect(result.message).toContain('API Key')
  })

  it('测试连接在接口返回 200 时报告成功与耗时', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'OK' } }] }),
      }),
    )

    const result = await testApiConnection({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test-token',
      model: 'gpt-4o-mini',
    })
    expect(result.ok).toBe(true)
    expect(result.message).toContain('已连通')
  })

  it('获取模型列表在缺少 API Key 时抛出友好中文错误', async () => {
    await expect(
      fetchAvailableModels({
        baseUrl: 'https://api.openai.com/v1',
        apiKey: '',
      }),
    ).rejects.toThrow('API Key')
  })

  it('能解析 OpenAI 标准模型列表并去重排序', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: [
            { id: 'gpt-4o-mini' },
            { id: 'deepseek-chat' },
            { id: 'gpt-4o-mini' },
            { id: 'claude-3-5-haiku' },
          ],
        }),
      }),
    )

    const models = await fetchAvailableModels({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test-token',
    })
    expect(models).toEqual(['claude-3-5-haiku', 'deepseek-chat', 'gpt-4o-mini'])
  })

  it('获取模型遇到 HTTP 401 时提示鉴权失败', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
      }),
    )

    await expect(
      fetchAvailableModels({
        baseUrl: 'https://api.openai.com/v1',
        apiKey: 'sk-invalid',
      }),
    ).rejects.toThrow('鉴权失败')
  })
})
