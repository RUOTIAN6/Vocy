import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { YouTubeStage } from 'capacitor-youtube-stage'
import type {
  ApiConfig,
  CaptionTrack,
  SubtitleCue,
  SubtitleDisplayMode,
  TranslationSource,
} from '@/types/subtitle'
import {
  mergeTranslationCache,
  readTranslationCache,
} from '@/services/translation-cache'
import { translateSubtitlesInBatches } from '@/services/translation-service'
import { fetchYouTubeTrackCues } from '@/services/youtube-web-api'

export interface UseSubtitlesOptions {
  videoId: string | null
  currentTime: number
  apiConfig: ApiConfig
  targetLanguage: string
  preferOfficialChinese: boolean
  onCacheUpdated?: () => void
}

/**
 * 二分查找定位当前播放句索引 O(log N)
 */
function findActiveCueIndex(cues: SubtitleCue[], time: number): number {
  if (cues.length === 0) return -1
  let low = 0
  let high = cues.length - 1
  let candidate = -1

  while (low <= high) {
    const mid = (low + high) >> 1
    if (cues[mid].startTime <= time) {
      candidate = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return candidate
}

/**
 * 字幕管理、官方中文/AI 翻译切换与遮罩偷看 Hook
 */
export function useSubtitles(options: UseSubtitlesOptions) {
  const {
    videoId,
    currentTime,
    apiConfig,
    targetLanguage,
    preferOfficialChinese,
    onCacheUpdated,
  } = options

  const [tracks, setTracks] = useState<CaptionTrack[]>([])
  const [selectedTrackLang, setSelectedTrackLang] = useState('en')
  const [rawCues, setRawCues] = useState<Array<{ id: string; startTime: number; endTime: number; text: string }>>([])
  const [officialTranslations, setOfficialTranslations] = useState<Record<string, string>>({})
  const [aiTranslations, setAiTranslations] = useState<Record<string, string>>({})
  const [translationSource, setTranslationSource] = useState<TranslationSource>(
    preferOfficialChinese ? 'official' : 'ai',
  )
  const [displayMode, setDisplayMode] = useState<SubtitleDisplayMode>('bilingual')
  const [peekedCueIds, setPeekedCueIds] = useState<Set<string>>(() => new Set())
  const [isTranslating, setIsTranslating] = useState(false)
  const [translationError, setTranslationError] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const lastWindowStartRef = useRef<number>(-999)

  const hasOfficialTranslations = useMemo(
    () => Object.keys(officialTranslations).length > 0,
    [officialTranslations],
  )

  // 合并当前翻译源得到最终渲染台词列表
  const cues: SubtitleCue[] = useMemo(() => {
    const activeMap =
      translationSource === 'official' && hasOfficialTranslations
        ? { ...aiTranslations, ...officialTranslations }
        : { ...officialTranslations, ...aiTranslations }

    return rawCues.map((item) => ({
      ...item,
      translation: activeMap[item.id],
    }))
  }, [aiTranslations, hasOfficialTranslations, officialTranslations, rawCues, translationSource])

  const activeIndex = useMemo(() => findActiveCueIndex(cues, currentTime), [cues, currentTime])
  const activeCue = activeIndex >= 0 ? cues[activeIndex] : null

  const applyTracks = useCallback((_vid: string, nextTracks: CaptionTrack[]) => {
    setTracks(nextTracks)
  }, [])

  const applySubtitles = useCallback(
    (
      nextVideoId: string,
      languageCode: string,
      nextCues: Array<{ id: string; startTime: number; endTime: number; text: string }>,
    ) => {
      abortRef.current?.abort()
      lastWindowStartRef.current = -999
      setSelectedTrackLang(languageCode)
      setRawCues(nextCues)
      setPeekedCueIds(new Set())
      setTranslationError(null)
      setOfficialTranslations({})

      const cached = readTranslationCache({
        videoId: nextVideoId,
        trackLang: languageCode,
        targetLang: targetLanguage,
        model: apiConfig.model,
      })
      setAiTranslations(cached)
    },
    [apiConfig.model, targetLanguage],
  )

  const applyOfficialTranslations = useCallback(
    (_vid: string, _lang: string, map: Record<string, string>) => {
      setOfficialTranslations(map)
      if (preferOfficialChinese && Object.keys(map).length > 0) {
        setTranslationSource('official')
      }
    },
    [preferOfficialChinese],
  )

  // 按当前播放进度附近窗口按需翻译（每次仅翻 2 批 × 15 句 = 30 句），避免长视频一次性烧完 Token
  const triggerAiTranslation = useCallback(
    async (forceRun = false, onlyNearWindow = true) => {
      if (!videoId || rawCues.length === 0) return
      if (!apiConfig.apiKey.trim()) {
        if (forceRun) {
          setTranslationError('请先在「设置」中填入大模型 API Key')
        }
        return
      }

      const anchor = Math.max(0, activeIndex)
      const windowStart = onlyNearWindow ? Math.max(0, anchor - 3) : 0
      const windowEnd = onlyNearWindow ? Math.min(rawCues.length, anchor + 27) : rawCues.length
      const candidates = rawCues.slice(windowStart, windowEnd)
      const missingCues = candidates.filter((c) => !aiTranslations[c.id])
      if (missingCues.length === 0) return

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setIsTranslating(true)
      setTranslationError(null)

      const cacheParts = {
        videoId,
        trackLang: selectedTrackLang,
        targetLang: targetLanguage,
        model: apiConfig.model,
      }

      try {
        await translateSubtitlesInBatches({
          apiConfig,
          targetLanguage,
          cues: missingCues,
          priorityIndex: 0,
          batchSize: 15,
          concurrency: 2,
          signal: controller.signal,
          onBatchComplete: (batchMap) => {
            mergeTranslationCache(cacheParts, batchMap)
            setAiTranslations((prev) => ({ ...prev, ...batchMap }))
            onCacheUpdated?.()
          },
        })
      } catch (err) {
        if (!controller.signal.aborted) {
          setTranslationError(err instanceof Error ? err.message : 'AI 翻译失败')
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsTranslating(false)
        }
      }
    },
    [
      activeIndex,
      aiTranslations,
      apiConfig,
      onCacheUpdated,
      rawCues,
      selectedTrackLang,
      targetLanguage,
      videoId,
    ],
  )

  // 自动按需窗口翻译：切视频、切回 AI 模式，或播放/跳转到新段落时触发
  useEffect(() => {
    if (!videoId || rawCues.length === 0 || !apiConfig.apiKey.trim()) return
    const shouldUseAi =
      translationSource === 'ai' || !preferOfficialChinese || !hasOfficialTranslations
    if (!shouldUseAi) return

    const anchor = Math.max(0, activeIndex)
    const movedFar = Math.abs(anchor - lastWindowStartRef.current) >= 12
    const windowHasMissing = rawCues
      .slice(anchor, Math.min(rawCues.length, anchor + 15))
      .some((c) => !aiTranslations[c.id])

    if (windowHasMissing && movedFar && !isTranslating) {
      lastWindowStartRef.current = anchor
      void triggerAiTranslation(false, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, activeIndex, translationSource, hasOfficialTranslations, apiConfig.apiKey, rawCues.length])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const selectTrack = useCallback(
    (track: CaptionTrack) => {
      setSelectedTrackLang(track.languageCode)
      if (Capacitor.isNativePlatform()) {
        void YouTubeStage.selectCaptionTrack({
          languageCode: track.languageCode,
          baseUrl: track.baseUrl,
        })
      } else if (videoId) {
        void fetchYouTubeTrackCues(videoId, track)
          .then((nextCues) => {
            applySubtitles(videoId, track.languageCode, nextCues)
          })
          .catch(() => {
            setTranslationError('切换字幕轨道失败，请重试')
          })
      }
    },
    [applySubtitles, videoId],
  )

  const togglePeekCue = useCallback((cueId: string) => {
    setPeekedCueIds((prev) => {
      const next = new Set(prev)
      if (next.has(cueId)) {
        next.delete(cueId)
      } else {
        next.add(cueId)
      }
      return next
    })
  }, [])

  const cycleDisplayMode = useCallback(() => {
    const order: SubtitleDisplayMode[] = ['bilingual', 'englishOnly', 'chineseOnly', 'blind', 'none']
    setDisplayMode((prev) => order[(order.indexOf(prev) + 1) % order.length])
  }, [])

  // 切换显示模式时重置临时偷看记录，保持自测体验一致
  const changeDisplayMode = useCallback((mode: SubtitleDisplayMode) => {
    setDisplayMode(mode)
    setPeekedCueIds(new Set())
  }, [])

  return {
    tracks,
    selectedTrackLang,
    cues,
    activeIndex,
    activeCue,
    hasOfficialTranslations,
    translationSource,
    displayMode,
    peekedCueIds,
    isTranslating,
    translationError,
    setTranslationSource,
    changeDisplayMode,
    cycleDisplayMode,
    togglePeekCue,
    selectTrack,
    applyTracks,
    applySubtitles,
    applyOfficialTranslations,
    triggerAiTranslation,
  }
}
