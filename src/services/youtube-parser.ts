import type { CaptionTrack } from '../types/subtitle'

export const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/
export const ANDROID_UA = 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip'
export const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export const FEED_QUERY_POOLS: Record<string, string[]> = {
  全部: [
    'National Geographic documentary full episode',
    'Veritasium science documentary',
    '3Blue1Brown explained',
    'Lex Fridman podcast highlight',
    'TED talk inspiring ideas',
    'Vox explained documentary',
  ],
  科技: [
    'Veritasium technology engineering',
    '3Blue1Brown deep learning',
    'Fireship programming explained',
    'Two Minute Papers AI',
  ],
  纪录片: [
    'National Geographic full episode documentary',
    'BBC Earth documentary',
    'DW Documentary english',
    'Vox borders documentary',
  ],
  播客: [
    'Lex Fridman podcast clip',
    'Huberman Lab podcast english',
    'The Diary Of A CEO podcast',
    'Conan O Brien podcast interview',
  ],
  英语学习: [
    'TED talk english subtitles',
    'BBC Learning English conversation',
    'Stanford commencement speech',
    'English shadowing practice natural speech',
  ],
  访谈: [
    'Mariana van Zeller interview',
    '60 Minutes full interview',
    'Hot Ones interview',
    'GQ actually me interview',
  ],
}

export interface ParsedSearchVideo {
  videoId: string
  title: string
  channelName: string
  viewsText: string
  publishedText: string
  durationText: string
  durationSeconds: number
  thumbnailUrl: string
}

/**
 * 校验字幕轨地址是否属于官方 YouTube timedtext HTTPS 接口
 */
export function isAllowedTimedTextUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'www.youtube.com' || parsed.hostname === 'youtube.com') &&
      parsed.pathname === '/api/timedtext'
    )
  } catch {
    return false
  }
}

/**
 * 将 `HH:MM:SS` / `MM:SS` 时长文本转换为秒数
 */
export function parseDurationToSeconds(text: string): number {
  if (!text) return 0
  const parts = text
    .split(':')
    .map((p) => Number(p))
    .filter((n) => Number.isFinite(n))
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  if (parts.length === 1) return parts[0]
  return 0
}

/**
 * 按分类与轮换 seed 获取推荐流搜索词
 */
export function getFeedQueryForCategory(category: string, seed: number): string {
  const pool = FEED_QUERY_POOLS[category] ?? FEED_QUERY_POOLS['全部']
  const safeSeed = Math.abs(Math.floor(seed) || 0)
  return pool[safeSeed % pool.length]
}

/**
 * 从 YouTube 搜索结果页 HTML 中提取视频列表（共享给本地 Vite 代理与 iPad 原生 CapacitorHttp）
 */
export function parseYouTubeSearchHtml(html: string, limit = 18): ParsedSearchVideo[] {
  if (!html) return []
  const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/)
  if (!match) return []

  let data: {
    contents?: {
      twoColumnSearchResultsRenderer?: {
        primaryContents?: {
          sectionListRenderer?: {
            contents?: Array<{
              itemSectionRenderer?: {
                contents?: Array<{
                  videoRenderer?: {
                    videoId?: string
                    title?: { runs?: Array<{ text?: string }>; simpleText?: string }
                    ownerText?: { runs?: Array<{ text?: string }> }
                    shortViewCountText?: { simpleText?: string }
                    publishedTimeText?: { simpleText?: string }
                    lengthText?: { simpleText?: string }
                    thumbnail?: { thumbnails?: Array<{ url?: string }> }
                  }
                }>
              }
            }>
          }
        }
      }
    }
  }

  try {
    data = JSON.parse(match[1]) as typeof data
  } catch {
    return []
  }

  const sections =
    data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
      ?.contents ?? []
  const videos: ParsedSearchVideo[] = []
  const seen = new Set<string>()

  for (const sec of sections) {
    const items = sec.itemSectionRenderer?.contents ?? []
    for (const item of items) {
      const v = item.videoRenderer
      if (!v?.videoId || !VIDEO_ID_REGEX.test(v.videoId) || seen.has(v.videoId)) continue
      seen.add(v.videoId)

      const title =
        v.title?.runs?.map((r) => r.text ?? '').join('') || v.title?.simpleText || v.videoId
      const durationText = v.lengthText?.simpleText ?? ''
      const thumbs = v.thumbnail?.thumbnails ?? []
      const thumbnailUrl =
        thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`

      videos.push({
        videoId: v.videoId,
        title,
        channelName: v.ownerText?.runs?.[0]?.text ?? 'YouTube',
        viewsText: v.shortViewCountText?.simpleText ?? '',
        publishedText: v.publishedTimeText?.simpleText ?? '',
        durationText: durationText || 'LIVE',
        durationSeconds: parseDurationToSeconds(durationText),
        thumbnailUrl,
      })

      if (videos.length >= limit) return videos
    }
  }

  return videos
}

/**
 * 解析 Innertube ANDROID 播放器返回的标题、时长与字幕轨清单
 */
export function parseInnertubePlayerTracks(
  payload: unknown,
  fallbackVideoId: string,
): { title: string; durationSeconds: number; tracks: CaptionTrack[] } {
  const pjson = (payload && typeof payload === 'object' ? payload : {}) as {
    videoDetails?: { title?: string; lengthSeconds?: string }
    captions?: {
      playerCaptionsTracklistRenderer?: {
        captionTracks?: Array<{
          languageCode?: string
          baseUrl?: string
          kind?: string
          isTranslatable?: boolean
          name?: { simpleText?: string; runs?: Array<{ text?: string }> }
        }>
      }
    }
  }

  const rawTracks = pjson.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []
  const tracks: CaptionTrack[] = rawTracks
    .map((t) => {
      const nameText =
        t.name?.simpleText ??
        t.name?.runs?.map((r) => r.text ?? '').join('') ??
        t.languageCode ??
        '字幕'
      return {
        languageCode: t.languageCode ?? 'und',
        name: t.kind === 'asr' ? `${nameText} (自动)` : nameText,
        baseUrl: t.baseUrl ?? '',
        isAutoGenerated: t.kind === 'asr',
        isTranslatable: Boolean(t.isTranslatable),
      }
    })
    .filter((t) => isAllowedTimedTextUrl(t.baseUrl))

  return {
    title: pjson.videoDetails?.title ?? `YouTube 视频 (${fallbackVideoId})`,
    durationSeconds: Number(pjson.videoDetails?.lengthSeconds ?? 0) || 0,
    tracks,
  }
}
