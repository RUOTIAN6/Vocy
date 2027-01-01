import { Capacitor, CapacitorHttp } from '@capacitor/core'
import type { CaptionTrack } from '@/types/subtitle'
import {
  alignOfficialTranslations,
  parseJson3Captions,
  parseTimedTextXml,
  pickChineseCaptionTrack,
  pickPreferredCaptionTrack,
} from './youtube-captions'
import {
  ANDROID_UA,
  DESKTOP_UA,
  VIDEO_ID_REGEX,
  getFeedQueryForCategory,
  isAllowedTimedTextUrl,
  parseInnertubePlayerTracks,
  parseYouTubeSearchHtml,
} from './youtube-parser'

export interface YouTubeSearchVideo {
  videoId: string
  title: string
  channelName: string
  viewsText: string
  publishedText: string
  durationText: string
  durationSeconds: number
  thumbnailUrl: string
}

export interface YouTubeCaptionsResponse {
  videoId: string
  title: string
  durationSeconds: number
  tracks: CaptionTrack[]
  selectedLanguageCode: string
  cues: Array<{ id: string; startTime: number; endTime: number; text: string }>
  officialTranslations: Record<string, string>
  officialLanguageCode: string
}

async function fetchNativeTrackCues(videoId: string, lang: string, baseUrl: string) {
  const jsonUrl = new URL(baseUrl)
  jsonUrl.searchParams.set('fmt', 'json3')

  const jsonResp = await CapacitorHttp.request({
    url: jsonUrl.toString(),
    method: 'GET',
    headers: { 'User-Agent': ANDROID_UA },
    responseType: 'text',
  })

  if (jsonResp.status >= 200 && jsonResp.status < 300) {
    const raw =
      typeof jsonResp.data === 'string'
        ? jsonResp.data
        : jsonResp.data
          ? JSON.stringify(jsonResp.data)
          : ''
    if (raw.trim().startsWith('{')) {
      try {
        const parsed = parseJson3Captions(JSON.parse(raw), videoId, lang)
        if (parsed.length > 0) return parsed
      } catch {
        // 继续尝试 XML 兜底
      }
    }
    if (raw.includes('<timedtext') || raw.includes('<transcript')) {
      const xmlParsed = parseTimedTextXml(raw, videoId, lang)
      if (xmlParsed.length > 0) return xmlParsed
    }
  }

  const xmlUrl = new URL(baseUrl)
  xmlUrl.searchParams.delete('fmt')
  const xmlResp = await CapacitorHttp.request({
    url: xmlUrl.toString(),
    method: 'GET',
    headers: { 'User-Agent': ANDROID_UA },
    responseType: 'text',
  })
  if (xmlResp.status >= 200 && xmlResp.status < 300) {
    const xmlText = typeof xmlResp.data === 'string' ? xmlResp.data : ''
    return parseTimedTextXml(xmlText, videoId, lang)
  }
  return []
}

async function searchYouTubeNative(query: string): Promise<YouTubeSearchVideo[]> {
  const trimmed = query.trim()
  if (!trimmed) return []
  const resp = await CapacitorHttp.request({
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(trimmed)}`,
    method: 'GET',
    headers: {
      'User-Agent': DESKTOP_UA,
      'Accept-Language': 'en-US,en;q=0.9',
    },
    responseType: 'text',
  })
  if (resp.status < 200 || resp.status >= 300) {
    throw new Error(`搜索 YouTube 失败（HTTP ${resp.status}）`)
  }
  const html = typeof resp.data === 'string' ? resp.data : ''
  return parseYouTubeSearchHtml(html, 18)
}

/**
 * 执行真实 YouTube 站内搜索
 * - iPad 原生端：经 CapacitorHttp（URLSession）直连 YouTube，无 CORS 限制
 * - 桌面 Web 端：经本地 Vite 代理 `/api/yt/search`
 */
export async function searchYouTubeVideos(
  query: string,
  signal?: AbortSignal,
): Promise<YouTubeSearchVideo[]> {
  if (Capacitor.isNativePlatform()) {
    return searchYouTubeNative(query)
  }
  const resp = await fetch(`/api/yt/search?q=${encodeURIComponent(query.trim())}`, { signal })
  if (!resp.ok) {
    throw new Error(`搜索 YouTube 失败（HTTP ${resp.status}）`)
  }
  const data = (await resp.json()) as { videos?: YouTubeSearchVideo[]; error?: string }
  if (data.error) throw new Error(data.error)
  return Array.isArray(data.videos) ? data.videos : []
}

/**
 * 按分类与轮换 seed 实时刷新真实 YouTube 推荐视频列表
 */
export async function fetchYouTubeFeed(
  category: string,
  seed: number,
  signal?: AbortSignal,
): Promise<YouTubeSearchVideo[]> {
  if (Capacitor.isNativePlatform()) {
    return searchYouTubeNative(getFeedQueryForCategory(category, seed))
  }
  const params = new URLSearchParams({
    category,
    seed: String(Math.max(0, Math.floor(seed))),
  })
  const resp = await fetch(`/api/yt/feed?${params.toString()}`, { signal })
  if (!resp.ok) {
    throw new Error(`刷新推荐失败（HTTP ${resp.status}）`)
  }
  const data = (await resp.json()) as { videos?: YouTubeSearchVideo[]; error?: string }
  if (data.error) throw new Error(data.error)
  return Array.isArray(data.videos) ? data.videos : []
}

/**
 * 获取指定 YouTube 视频的真实信息、字幕轨道与首轨字幕
 */
export async function fetchYouTubeCaptions(
  videoId: string,
  preferOfficialChinese: boolean,
  signal?: AbortSignal,
): Promise<YouTubeCaptionsResponse> {
  if (Capacitor.isNativePlatform()) {
    if (!VIDEO_ID_REGEX.test(videoId)) {
      throw new Error('无效的 YouTube 视频 ID')
    }
    const resp = await CapacitorHttp.request({
      url: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': ANDROID_UA,
      },
      data: {
        videoId,
        context: {
          client: {
            clientName: 'ANDROID',
            clientVersion: '20.10.38',
            hl: 'en',
            gl: 'US',
          },
        },
      },
    })
    if (resp.status < 200 || resp.status >= 300) {
      throw new Error(`获取 YouTube 视频信息失败（HTTP ${resp.status}）`)
    }
    // NOTE: iOS 上 CapacitorHttp 有时会返回未解析的 JSON 字符串，必须先解析再提取字幕轨
    let parsedBody: unknown = resp.data
    if (typeof parsedBody === 'string') {
      try {
        parsedBody = JSON.parse(parsedBody)
      } catch {
        throw new Error('解析 YouTube 视频信息失败')
      }
    }
    const { title, durationSeconds, tracks } = parseInnertubePlayerTracks(parsedBody, videoId)
    const preferred = pickPreferredCaptionTrack(tracks)
    if (!preferred) {
      return {
        videoId,
        title,
        durationSeconds,
        tracks,
        selectedLanguageCode: '',
        cues: [],
        officialTranslations: {},
        officialLanguageCode: '',
      }
    }

    const cues = await fetchNativeTrackCues(videoId, preferred.languageCode, preferred.baseUrl)
    let officialTranslations: Record<string, string> = {}
    let officialLanguageCode = ''
    if (preferOfficialChinese && cues.length > 0) {
      const zhTrack = pickChineseCaptionTrack(tracks)
      if (zhTrack && zhTrack.baseUrl !== preferred.baseUrl) {
        const zhCues = await fetchNativeTrackCues(videoId, zhTrack.languageCode, zhTrack.baseUrl)
        officialTranslations = alignOfficialTranslations(cues, zhCues)
        officialLanguageCode = zhTrack.languageCode
      }
    }
    return {
      videoId,
      title,
      durationSeconds,
      tracks,
      selectedLanguageCode: preferred.languageCode,
      cues,
      officialTranslations,
      officialLanguageCode,
    }
  }

  const params = new URLSearchParams({
    v: videoId,
    preferOfficialChinese: preferOfficialChinese ? '1' : '0',
  })
  const resp = await fetch(`/api/yt/captions?${params.toString()}`, { signal })
  if (!resp.ok) {
    throw new Error(`获取 YouTube 字幕失败（HTTP ${resp.status}）`)
  }
  const data = (await resp.json()) as YouTubeCaptionsResponse & { error?: string }
  if (data.error) throw new Error(data.error)
  return data
}

/**
 * 切换指定字幕轨并拉取该轨道的真实字幕
 */
export async function fetchYouTubeTrackCues(
  videoId: string,
  track: CaptionTrack,
  signal?: AbortSignal,
): Promise<Array<{ id: string; startTime: number; endTime: number; text: string }>> {
  if (Capacitor.isNativePlatform()) {
    if (!VIDEO_ID_REGEX.test(videoId) || !isAllowedTimedTextUrl(track.baseUrl)) {
      throw new Error('字幕轨参数无效')
    }
    return fetchNativeTrackCues(videoId, track.languageCode, track.baseUrl)
  }

  const params = new URLSearchParams({
    videoId,
    lang: track.languageCode,
    url: track.baseUrl,
  })
  const resp = await fetch(`/api/yt/track?${params.toString()}`, { signal })
  if (!resp.ok) {
    throw new Error(`切换字幕轨道失败（HTTP ${resp.status}）`)
  }
  const data = (await resp.json()) as {
    cues?: Array<{ id: string; startTime: number; endTime: number; text: string }>
    error?: string
  }
  if (data.error) throw new Error(data.error)
  return Array.isArray(data.cues) ? data.cues : []
}
