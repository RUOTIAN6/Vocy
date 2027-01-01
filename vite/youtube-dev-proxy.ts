import type { Plugin } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  alignOfficialTranslations,
  parseJson3Captions,
  parseTimedTextXml,
  pickChineseCaptionTrack,
  pickPreferredCaptionTrack,
} from '../src/services/youtube-captions'
import {
  ANDROID_UA,
  DESKTOP_UA,
  VIDEO_ID_REGEX,
  getFeedQueryForCategory,
  isAllowedTimedTextUrl,
  parseInnertubePlayerTracks,
  parseYouTubeSearchHtml,
} from '../src/services/youtube-parser'

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

async function fetchTrackCues(videoId: string, lang: string, baseUrl: string) {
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
  const videos = parseYouTubeSearchHtml(html, 18)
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

  const pjson = await playerResp.json()
  const { title, durationSeconds, tracks } = parseInnertubePlayerTracks(pjson, videoId)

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
 * NOTE: 绕过桌面浏览器匿名跨域与 timedtext 空响应限制；iPad 真机端直接走 CapacitorHttp 原生 URLSession。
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
          const seed = Number(parsedUrl.searchParams.get('seed') ?? 0) || 0
          await handleSearch(getFeedQueryForCategory(category, seed), res)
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
