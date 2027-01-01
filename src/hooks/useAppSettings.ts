import { useCallback, useEffect, useState } from 'react'
import { YouTubeStage } from 'capacitor-youtube-stage'
import { Capacitor } from '@capacitor/core'
import type { ApiConfig, StudyPreferences } from '@/types/subtitle'
import { getThemePreset } from '@/styles/themes'
import { loadApiKeySecret, saveApiKeySecret } from '@/services/secret-storage'
import {
  clearTranslationCache,
  formatBytes,
  getTranslationCacheBytes,
} from '@/services/translation-cache'

const API_META_KEY = 'ytlearn_api_meta_v1'
const PREFS_KEY = 'ytlearn_study_prefs_v1'

const DEFAULT_API_CONFIG: ApiConfig = {
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
}

const DEFAULT_PREFERENCES: StudyPreferences = {
  theme: 'amber',
  targetLanguage: '简体中文',
  preferOfficialChinese: true,
  autoEnterStudy: true,
  loopTailBufferMs: 200,
  autoFollowScroll: true,
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) }
  } catch {
    return fallback
  }
}

/**
 * 全局应用设置 Hook
 * - API Base URL / Model 与精听偏好存储在 localStorage
 * - API Key 独立经由 secret-storage 存取（iOS 原生端走 Keychain）
 */
export function useAppSettings() {
  const [apiConfig, setApiConfig] = useState<ApiConfig>(() => {
    const meta = readJson<{ baseUrl: string; model: string }>(API_META_KEY, {
      baseUrl: DEFAULT_API_CONFIG.baseUrl,
      model: DEFAULT_API_CONFIG.model,
    })
    return { ...DEFAULT_API_CONFIG, baseUrl: meta.baseUrl, model: meta.model }
  })

  const [preferences, setPreferences] = useState<StudyPreferences>(() =>
    readJson<StudyPreferences>(PREFS_KEY, DEFAULT_PREFERENCES),
  )

  const [cacheSizeText, setCacheSizeText] = useState<string>(() =>
    formatBytes(getTranslationCacheBytes()),
  )

  const refreshCacheSize = useCallback(() => {
    setCacheSizeText(formatBytes(getTranslationCacheBytes()))
  }, [])

  // 启动时异步从系统 Keychain 载入 API Key
  useEffect(() => {
    let active = true
    void loadApiKeySecret().then((key) => {
      if (!active || !key) return
      setApiConfig((prev) => ({ ...prev, apiKey: key }))
    })
    return () => {
      active = false
    }
  }, [])

  // 实时同步主题变量到根节点（原生端保持透明画布并同步底层容器颜色，避免遮挡视频画面）
  useEffect(() => {
    const preset = getThemePreset(preferences.theme)
    document.documentElement.dataset.theme = preset.id
    if (Capacitor.isNativePlatform()) {
      document.documentElement.classList.add('is-native-ios')
      document.body.style.backgroundColor = 'transparent'
      void YouTubeStage.setCanvasColor({ hex: preset.bodyBg })
    } else {
      document.documentElement.classList.remove('is-native-ios')
      document.body.style.backgroundColor = preset.bodyBg
    }
  }, [preferences.theme])

  const updateApiConfig = useCallback(async (next: ApiConfig) => {
    const normalized: ApiConfig = {
      baseUrl: next.baseUrl.trim() || DEFAULT_API_CONFIG.baseUrl,
      apiKey: next.apiKey.trim(),
      model: next.model.trim() || DEFAULT_API_CONFIG.model,
    }
    setApiConfig(normalized)
    localStorage.setItem(
      API_META_KEY,
      JSON.stringify({ baseUrl: normalized.baseUrl, model: normalized.model }),
    )
    await saveApiKeySecret(normalized.apiKey)
  }, [])

  const updatePreferences = useCallback((patch: Partial<StudyPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch }
      localStorage.setItem(PREFS_KEY, JSON.stringify(next))
      if (
        Capacitor.isNativePlatform() &&
        typeof patch.preferOfficialChinese === 'boolean'
      ) {
        void YouTubeStage.setPreferences({
          preferOfficialChinese: next.preferOfficialChinese,
        })
      }
      return next
    })
  }, [])

  const clearAllTranslationCache = useCallback(() => {
    clearTranslationCache()
    refreshCacheSize()
  }, [refreshCacheSize])

  return {
    apiConfig,
    preferences,
    cacheSizeText,
    updateApiConfig,
    updatePreferences,
    refreshCacheSize,
    clearAllTranslationCache,
  }
}
