import { describe, expect, it } from 'vitest'
import {
  buildChatCompletionsUrl,
  buildModelsUrl,
  classifySearchOrUrlInput,
  extractYouTubeVideoId,
  formatTimestamp,
  isYouTubeUrl,
  normalizeSafeHttpUrl,
} from '@/services/url-validator'

describe('url-validator', () => {
  it('拒绝危险协议并规范化普通 HTTP/HTTPS 地址', () => {
    expect(normalizeSafeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeSafeHttpUrl('data:text/html,hi')).toBeNull()
    expect(normalizeSafeHttpUrl('youtube.com')).toBe('https://youtube.com/')
    expect(normalizeSafeHttpUrl('https://api.openai.com/v1')).toBe('https://api.openai.com/v1')
  })

  it('严格校验 YouTube 官方域名白名单', () => {
    expect(isYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(true)
    expect(isYouTubeUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(true)
    expect(isYouTubeUrl('m.youtube.com/@OpenAI')).toBe(true)
    expect(isYouTubeUrl('https://notyoutube.com/watch?v=dQw4w9WgXcQ')).toBe(false)
    expect(isYouTubeUrl('javascript:youtube.com')).toBe(false)
    expect(isYouTubeUrl('programming')).toBe(false)
    expect(isYouTubeUrl('learn english podcast')).toBe(false)
  })

  it('准确区分视频链接、站内其他链接与普通搜索词（含 11 位英文词）', () => {
    expect(classifySearchOrUrlInput('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
      type: 'video',
      videoId: 'dQw4w9WgXcQ',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    })
    expect(classifySearchOrUrlInput('https://youtu.be/abc123_DEF9?t=30')).toEqual({
      type: 'video',
      videoId: 'abc123_DEF9',
      url: 'https://www.youtube.com/watch?v=abc123_DEF9',
    })
    expect(classifySearchOrUrlInput('https://www.youtube.com/@Veritasium')).toEqual({
      type: 'youtube-url',
      url: 'https://www.youtube.com/@Veritasium',
    })
    expect(classifySearchOrUrlInput('programming')).toEqual({
      type: 'search',
      query: 'programming',
      searchUrl: 'https://www.youtube.com/results?search_query=programming',
    })
    expect(classifySearchOrUrlInput('英语 精听 播客')).toEqual({
      type: 'search',
      query: '英语 精听 播客',
      searchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent('英语 精听 播客')}`,
    })
    expect(classifySearchOrUrlInput('https://notyoutube.com/watch?v=dQw4w9WgXcQ')?.type).toBe(
      'search',
    )
  })

  it('从多种 YouTube 链接格式提取 11 位视频 ID', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12')).toBe('dQw4w9WgXcQ')
    expect(extractYouTubeVideoId('https://youtube.com/shorts/abc123_DEF9')).toBe('abc123_DEF9')
    expect(extractYouTubeVideoId('https://m.youtube.com/watch?v=xyz987-AB12')).toBe('xyz987-AB12')
    expect(extractYouTubeVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(extractYouTubeVideoId('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull()
  })

  it('正确拼接 OpenAI 兼容接口 chat/completions 路径', () => {
    expect(buildChatCompletionsUrl('https://api.openai.com/v1')).toBe(
      'https://api.openai.com/v1/chat/completions',
    )
    expect(buildChatCompletionsUrl('https://api.openai.com/v1/')).toBe(
      'https://api.openai.com/v1/chat/completions',
    )
    expect(buildChatCompletionsUrl('https://my-proxy.example.com')).toBe(
      'https://my-proxy.example.com/v1/chat/completions',
    )
    expect(
      buildChatCompletionsUrl('https://api.deepseek.com/v1/chat/completions'),
    ).toBe('https://api.deepseek.com/v1/chat/completions')
    expect(
      buildChatCompletionsUrl('https://api.openai.com/v1/models'),
    ).toBe('https://api.openai.com/v1/chat/completions')
  })

  it('正确拼接 OpenAI 兼容接口 /models 路径', () => {
    expect(buildModelsUrl('https://api.openai.com/v1')).toBe('https://api.openai.com/v1/models')
    expect(buildModelsUrl('https://api.openai.com/v1/')).toBe('https://api.openai.com/v1/models')
    expect(buildModelsUrl('https://my-proxy.example.com')).toBe(
      'https://my-proxy.example.com/v1/models',
    )
    expect(buildModelsUrl('https://api.deepseek.com/v1/chat/completions')).toBe(
      'https://api.deepseek.com/v1/models',
    )
    expect(buildModelsUrl('https://api.deepseek.com/v1/models')).toBe(
      'https://api.deepseek.com/v1/models',
    )
  })

  it('正确格式化 mm:ss 与 hh:mm:ss 时间戳', () => {
    expect(formatTimestamp(6)).toBe('00:06')
    expect(formatTimestamp(6, true)).toBe('00:00:06')
    expect(formatTimestamp(3823)).toBe('01:03:43')
    expect(formatTimestamp(-5)).toBe('00:00')
  })
})
