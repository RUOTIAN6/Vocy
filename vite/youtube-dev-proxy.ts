import type { Plugin } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CaptionTrack } from '../src/types/subtitle'
import {
  alignOfficialTranslations,
  parseJson3Captions,
  parseTimedTextXml,
  pickChineseCaptionTrack,
  pickPreferredCaptionTrack,
} from '../src/services/youtube-captions'

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/
const ANDROID_UA = 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip'
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const FEED_QUERY_POOLS: Record<string, string[]> = {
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

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

function isAllowedTimedTextUrl(rawUrl: string): boolean {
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

async function fetchTrackCues(
  videoId: string,
  lang: string,
  baseUrl: string,
) {
  const url = new URL(baseUrl)
  url.searchParams.set('fmt', 'json3')

  const jsonResp = await fetch(url.toString(), {
    headers: { 'User-Agent': ANDROID_UA },
  })
  if (jsonResp.ok) {
    const text = await jsonResp.text()
    if (text.trim().startsWith('{')) {
      try {
        const parsed = parseJson3Captions(JSON.parse(text), videoId, lang)
        if (parsed.length > 0) return parsed
      } catch {
        // 继续尝试 XML 兜底
      }
    }
    if (text.includes('<timedtext') || text.includes('<transcript')) {
      const xmlParsed = parseTimedTextXml(text, videoId, lang)
      if (xmlParsed.length > 0) return xmlParsed
    }
  }

  // 再试一次无 fmt 参数（默认 XML）
  const xmlUrl = new URL(baseUrl)
  xmlUrl.searchParams.delete('fmt')
  const xmlResp = await fetch(xmlUrl.toString(), {
    headers: { 'User-Agent': ANDROID_UA },
  })
  if (xmlResp.ok) {
    const xmlText = await xmlResp.text()
    return parseTimedTextXml(xmlText, videoId, lang)
  }
  return []
}

function parseDurationToSeconds(text: string): number {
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

async function handleSearch(query: string, res: ServerResponse): Promise<void> {
  const trimmed = query.trim()
  if (!trimmed) {
    sendJson(res, 200, { videos: [] })
    return
  }

  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(trimmed)}`
  const resp = await fetch(searchUrl, {
    headers: {
      'User-Agent': DESKTOP_UA,
      'Accept-Language': 'en-US,en;q=0.9',
    },
  })

  if (!resp.ok) {
    sendJson(res, 502, { error: `YouTube 搜索请求失败（HTTP ${resp.status}）` })
    return
  }

  const html = await resp.text()
  const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/)
  if (!match) {
    sendJson(res, 200, { videos: [] })
    return
  }

  const data = JSON.parse(match[1]) as {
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

  const sections =
    data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
      ?.contents ?? []
  const videos: Array<{
    videoId: string
    title: string
    channelName: string
    viewsText: string
    publishedText: string
    durationText: string
    durationSeconds: number
    thumbnailUrl: string
  }> = []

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

      if (videos.length >= 18) break
    }
    if (videos.length >= 18) break
  }

  sendJson(res, 200, { videos })
}

async function handleCaptions(
  videoId: string,
  preferOfficialChinese: boolean,
  res: ServerResponse,
): Promise<void> {
  if (!VIDEO_ID_REGEX.test(videoId)) {
    sendJson(res, 400, { error: '无效的 YouTube 视频 ID' })
    return
  }

  const playerResp = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': ANDROID_UA,
    },
    body: JSON.stringify({
      videoId,
      context: {
        client: {
          clientName: 'ANDROID',
          clientVersion: '20.10.38',
          hl: 'en',
          gl: 'US',
        },
      },
    }),
  })

  if (!playerResp.ok) {
    sendJson(res, 502, { error: `获取 YouTube 视频信息失败（HTTP ${playerResp.status}）` })
    return
  }

  const pjson = (await playerResp.json()) as {
    videoDetails?: { title?: string; lengthSeconds?: string; author?: string }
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

  const title = pjson.videoDetails?.title ?? `YouTube 视频 (${videoId})`
  const durationSeconds = Number(pjson.videoDetails?.lengthSeconds ?? 0) || 0

  const preferred = pickPreferredCaptionTrack(tracks)
  if (!preferred) {
    sendJson(res, 200, {
      videoId,
      title,
      durationSeconds,
      tracks,
      selectedLanguageCode: '',
      cues: [],
      officialTranslations: {},
      officialLanguageCode: '',
    })
    return
  }

  const cues = await fetchTrackCues(videoId, preferred.languageCode, preferred.baseUrl)
  let officialTranslations: Record<string, string> = {}
  let officialLanguageCode = ''

  if (preferOfficialChinese && cues.length > 0) {
    const zhTrack = pickChineseCaptionTrack(tracks)
    if (zhTrack && zhTrack.baseUrl !== preferred.baseUrl) {
      const zhCues = await fetchTrackCues(videoId, zhTrack.languageCode, zhTrack.baseUrl)
      officialTranslations = alignOfficialTranslations(cues, zhCues)
      officialLanguageCode = zhTrack.languageCode
    }
  }

  sendJson(res, 200, {
    videoId,
    title,
    durationSeconds,
    tracks,
    selectedLanguageCode: preferred.languageCode,
    cues,
    officialTranslations,
    officialLanguageCode,
  })
}

/**
 * 仅在本地 dev/preview 服务器挂载的 YouTube 搜索与真实字幕代理插件
 * NOTE: 绕过浏览器匿名跨域与 timedtext 空响应限制；iPad 真机端直接走 WKWebView 同源登录态脚本。
 */
export function createYouTubeDevProxyPlugin(): Plugin {
  const attach = (
    middlewares: {
      use: (
        route: string,
        handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void,
      ) => void
    },
  ): void => {
    middlewares.use('/api/yt', async (req, res, next) => {
      if (req.method !== 'GET' || !req.url) {
        next()
        return
      }

      const parsedUrl = new URL(req.url, 'http://localhost')
      try {
        if (parsedUrl.pathname === '/search') {
          await handleSearch(parsedUrl.searchParams.get('q') ?? '', res)
          return
        }

        if (parsedUrl.pathname === '/feed') {
          const category = parsedUrl.searchParams.get('category') ?? '全部'
          const seed = Math.abs(Number(parsedUrl.searchParams.get('seed') ?? 0) || 0)
          const pool = FEED_QUERY_POOLS[category] ?? FEED_QUERY_POOLS['全部']
          const chosenQuery = pool[seed % pool.length]
          await handleSearch(chosenQuery, res)
          return
        }

        if (parsedUrl.pathname === '/captions') {
          const videoId = parsedUrl.searchParams.get('v') ?? ''
          const preferOfficialChinese = parsedUrl.searchParams.get('preferOfficialChinese') !== '0'
          await handleCaptions(videoId, preferOfficialChinese, res)
          return
        }

        if (parsedUrl.pathname === '/track') {
          const videoId = parsedUrl.searchParams.get('videoId') ?? ''
          const lang = parsedUrl.searchParams.get('lang') ?? 'en'
          const rawTrackUrl = parsedUrl.searchParams.get('url') ?? ''
          if (!VIDEO_ID_REGEX.test(videoId) || !isAllowedTimedTextUrl(rawTrackUrl)) {
            sendJson(res, 400, { error: '字幕轨参数无效' })
            return
          }
          const cues = await fetchTrackCues(videoId, lang, rawTrackUrl)
          sendJson(res, 200, { videoId, languageCode: lang, cues })
          return
        }

        next()
      } catch (err) {
        const message = err instanceof Error ? err.message : 'YouTube 代理请求失败'
        sendJson(res, 502, { error: message })
      }
    })
  }

  return {
    name: 'ytlearn-youtube-dev-proxy',
    configureServer(server) {
      attach(server.middlewares)
    },
    configurePreviewServer(server) {
      attach(server.middlewares)
    },
  }
}
