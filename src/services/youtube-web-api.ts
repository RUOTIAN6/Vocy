import type { CaptionTrack } from '@/types/subtitle'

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

/**
 * 调用本地代理执行真实 YouTube 站内搜索
 */
export async function searchYouTubeVideos(
  query: string,
  signal?: AbortSignal,
): Promise<YouTubeSearchVideo[]> {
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
 * 调用本地代理获取指定 YouTube 视频的真实信息、字幕轨道与首轨字幕
 */
export async function fetchYouTubeCaptions(
  videoId: string,
  preferOfficialChinese: boolean,
  signal?: AbortSignal,
): Promise<YouTubeCaptionsResponse> {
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
