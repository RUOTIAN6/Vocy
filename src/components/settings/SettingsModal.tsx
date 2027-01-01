import { useEffect, useMemo, useState } from 'react'
import { Check, Eye, EyeOff, Loader2, Lock, RefreshCw, XCircle } from 'lucide-react'
import type { ApiConfig, ApiTestResult, StudyPreferences } from '@/types/subtitle'
import { THEME_PRESETS } from '@/styles/themes'
import { fetchAvailableModels, testApiConnection } from '@/services/translation-service'
import { APP_VERSION } from '@/version'

interface SettingsModalProps {
  apiConfig: ApiConfig
  preferences: StudyPreferences
  cacheSizeText: string
  onSaveApiConfig: (next: ApiConfig) => Promise<void>
  onUpdatePreferences: (patch: Partial<StudyPreferences>) => void
  onClearCache: () => void
  onClearWebData: () => Promise<void>
  onClose: () => void
}

const MODEL_CACHE_KEY = 'ytlearn_fetched_models_v1'

// 首次拉取模型后，若当前值不在列表内，优先自动选中以下轻量高性价比对话模型
const PREFERRED_MODEL_HINTS = [
  'gpt-4o-mini',
  'gpt-4.1-mini',
  'deepseek-chat',
  'gemini-2.0-flash',
  'gemini-2.5-flash',
  'claude-3-5-haiku',
  'qwen-plus',
]

function normalizeCacheBaseUrl(raw: string): string {
  return raw.trim().toLowerCase().replace(/\/+$/, '')
}

function readCachedModels(baseUrl: string): string[] {
  try {
    const raw = localStorage.getItem(MODEL_CACHE_KEY)
    if (!raw) return []
    const map = JSON.parse(raw) as Record<string, string[]>
    const key = normalizeCacheBaseUrl(baseUrl)
    return Array.isArray(map[key]) ? map[key] : []
  } catch {
    return []
  }
}

function writeCachedModels(baseUrl: string, models: string[]): void {
  try {
    const raw = localStorage.getItem(MODEL_CACHE_KEY)
    const map = raw ? (JSON.parse(raw) as Record<string, string[]>) : {}
    map[normalizeCacheBaseUrl(baseUrl)] = models
    localStorage.setItem(MODEL_CACHE_KEY, JSON.stringify(map))
  } catch {
    // 忽略本地缓存写入失败
  }
}

function pickDefaultModel(models: string[], current: string): string {
  if (current && models.includes(current)) return current
  for (const hint of PREFERRED_MODEL_HINTS) {
    const hit = models.find((m) => m.toLowerCase().includes(hint))
    if (hit) return hit
  }
  return models[0] ?? current
}

/**
 * 自定义大模型 API 与精听偏好设置弹窗（独立高清分组表单 Sheet）
 * 流程：先填 Base URL 与 API Key → 获取模型列表 → 搜索/下拉选择目标模型 → 测试连接。
 * API Key 仅通过系统 Keychain / 会话隔离安全存储，模型列表缓存不含任何密钥。
 */
export function SettingsModal({
  apiConfig,
  preferences,
  cacheSizeText,
  onSaveApiConfig,
  onUpdatePreferences,
  onClearCache,
  onClearWebData,
  onClose,
}: SettingsModalProps) {
  const [baseUrl, setBaseUrl] = useState(apiConfig.baseUrl)
  const [apiKey, setApiKey] = useState(apiConfig.apiKey)
  const [showApiKey, setShowApiKey] = useState(true)
  const [model, setModel] = useState(apiConfig.model)

  const [fetchedModels, setFetchedModels] = useState<string[]>(() =>
    readCachedModels(apiConfig.baseUrl),
  )
  const [modelFilter, setModelFilter] = useState('')
  const [manualModelMode, setManualModelMode] = useState(false)
  const [isFetchingModels, setIsFetchingModels] = useState(false)
  const [modelsError, setModelsError] = useState<string | null>(null)
  const [modelsNotice, setModelsNotice] = useState<string | null>(null)

  const [isTesting, setIsTesting] = useState(false)
  const [testResult, setTestResult] = useState<ApiTestResult | null>(null)
  const [confirmLogout, setConfirmLogout] = useState(false)

  useEffect(() => {
    setBaseUrl(apiConfig.baseUrl)
    setApiKey(apiConfig.apiKey)
    setModel(apiConfig.model)
    setFetchedModels(readCachedModels(apiConfig.baseUrl))
  }, [apiConfig])

  // 切换 Base URL 时尝试加载该端点对应的已缓存模型列表
  useEffect(() => {
    const cached = readCachedModels(baseUrl)
    setFetchedModels(cached)
    setModelsError(null)
    setModelsNotice(null)
  }, [baseUrl])

  const filteredModels = useMemo(() => {
    const keyword = modelFilter.trim().toLowerCase()
    if (!keyword) return fetchedModels
    return fetchedModels.filter((m) => m.toLowerCase().includes(keyword))
  }, [fetchedModels, modelFilter])

  const showModelPicker = fetchedModels.length > 0 && !manualModelMode

  const handleFetchModels = async (): Promise<void> => {
    setIsFetchingModels(true)
    setModelsError(null)
    setModelsNotice(null)
    setTestResult(null)
    try {
      const models = await fetchAvailableModels({ baseUrl, apiKey })
      setFetchedModels(models)
      writeCachedModels(baseUrl, models)
      setManualModelMode(false)
      setModelFilter('')
      setModel((prev) => pickDefaultModel(models, prev))
      setModelsNotice(`已获取 ${models.length} 个模型`)
    } catch (err) {
      setModelsError(err instanceof Error ? err.message : '获取模型列表失败')
    } finally {
      setIsFetchingModels(false)
    }
  }

  const handleTestConnection = async (): Promise<void> => {
    setIsTesting(true)
    setTestResult(null)
    const candidate: ApiConfig = { baseUrl, apiKey, model }
    const result = await testApiConnection(candidate)
    setTestResult(result)
    setIsTesting(false)
  }

  const handleDone = async (): Promise<void> => {
    await onSaveApiConfig({ baseUrl, apiKey, model })
    onClose()
  }

  const handleLogoutClick = async (): Promise<void> => {
    if (!confirmLogout) {
      setConfirmLogout(true)
      return
    }
    await onClearWebData()
    setConfirmLogout(false)
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'var(--bg-backdrop)',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        zIndex: 100,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(92vw, 600px)',
          maxHeight: '90vh',
          borderRadius: 'var(--radius-modal)',
          backgroundColor: 'var(--bg-panel)',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--bg-modal-shadow)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* 弹窗顶栏 */}
        <div
          style={{
            height: '58px',
            padding: '0 22px',
            borderBottom: '1px solid var(--border-hairline)',
            display: 'grid',
            gridTemplateColumns: '1fr auto 1fr',
            alignItems: 'center',
            flexShrink: 0,
          }}
        >
          <div />
          <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
            设置
          </h2>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => {
                void handleDone()
              }}
              style={{
                fontSize: '15px',
                fontWeight: 600,
                color: 'var(--accent-bright)',
              }}
            >
              完成
            </button>
          </div>
        </div>

        {/* 分组表单主体 */}
        <div
          className="subtle-scroll"
          style={{
            flex: 1,
            padding: '18px 22px 26px',
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
          }}
        >
          {/* 分组 0：外观主题 */}
          <section>
            <div style={sectionTitleStyle}>外观配色</div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                gap: '10px',
              }}
            >
              {THEME_PRESETS.map((preset) => {
                const active = preferences.theme === preset.id
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdatePreferences({ theme: preset.id })}
                    style={{
                      padding: '10px 6px',
                      borderRadius: '14px',
                      backgroundColor: 'var(--bg-group-row)',
                      border: active
                        ? `1.5px solid ${preset.swatchColor}`
                        : '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '7px',
                      transition: 'border-color 0.14s ease, transform 0.12s ease',
                    }}
                  >
                    <span
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        background: `linear-gradient(135deg, ${preset.previewBg} 46%, ${preset.swatchColor} 46%)`,
                        border: preset.isLight
                          ? '1px solid #cbd5e1'
                          : '1px solid rgba(255,255,255,0.18)',
                        boxShadow: active ? `0 0 0 3px var(--accent-ring)` : 'none',
                      }}
                    />
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: active ? 600 : 400,
                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      {preset.shortName}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* 分组 1：自定义大模型 API */}
          <section>
            <div style={sectionTitleStyle}>自定义大模型 API</div>
            <div style={groupCardStyle}>
              <label style={formRowStyle}>
                <span style={labelStyle}>Base URL</span>
                <input
                  type="url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                  style={inputStyle}
                />
              </label>

              <div style={{ ...formRowStyle, borderTop: '1px solid var(--border-subtle)' }}>
                <span style={labelStyle}>API Key</span>
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-...（存入系统钥匙串）"
                    spellCheck={false}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    aria-label="API Key"
                    style={{
                      ...inputStyle,
                      width: '100%',
                      fontFamily: apiKey
                        ? 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
                        : 'inherit',
                      fontSize: apiKey ? '13px' : '14px',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((prev) => !prev)}
                    aria-label={showApiKey ? '隐藏 API Key' : '显示 API Key'}
                    title={showApiKey ? '隐藏 API Key' : '显示 API Key'}
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '50%',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--text-secondary)',
                      flexShrink: 0,
                    }}
                  >
                    {showApiKey ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                  <span
                    title="存入系统钥匙串"
                    style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}
                  >
                    <Lock size={14} color="var(--text-dim)" />
                  </span>
                </div>
              </div>

              {/* 先获取模型再选择 */}
              <div
                style={{
                  padding: '12px 16px',
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                    <span style={labelStyle}>Model</span>
                    {modelsNotice ? (
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-pill)',
                          backgroundColor: 'var(--success-bg)',
                          color: 'var(--success-text)',
                          fontSize: '11px',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {modelsNotice}
                      </span>
                    ) : null}
                  </div>

                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                    {fetchedModels.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setManualModelMode((prev) => !prev)}
                        style={{
                          fontSize: '12px',
                          color: 'var(--text-secondary)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {manualModelMode ? '从列表选' : '手动输入'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={isFetchingModels}
                      onClick={() => {
                        void handleFetchModels()
                      }}
                      style={{
                        height: '30px',
                        padding: '0 12px',
                        borderRadius: 'var(--radius-pill)',
                        backgroundColor: 'var(--accent-tint-medium)',
                        border: '1px solid var(--accent-border)',
                        color: 'var(--accent-bright)',
                        fontSize: '12px',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {isFetchingModels ? (
                        <Loader2 size={12} className="spin-icon" />
                      ) : (
                        <RefreshCw size={12} />
                      )}
                      <span>{isFetchingModels ? '获取中…' : '获取模型'}</span>
                    </button>
                  </div>
                </div>

                {showModelPicker ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {fetchedModels.length > 8 ? (
                      <input
                        type="text"
                        value={modelFilter}
                        onChange={(e) => setModelFilter(e.target.value)}
                        placeholder={`筛选模型名称（共 ${fetchedModels.length} 个）…`}
                        aria-label="筛选模型名称"
                        style={{
                          height: '34px',
                          padding: '0 12px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--bg-input)',
                          border: '1px solid var(--border-subtle)',
                          outline: 'none',
                          fontSize: '13px',
                          color: 'var(--text-primary)',
                          userSelect: 'text',
                        }}
                      />
                    ) : null}
                    <select
                      aria-label="选择模型"
                      value={filteredModels.includes(model) ? model : (filteredModels[0] ?? '')}
                      onChange={(e) => setModel(e.target.value)}
                      style={{
                        height: '38px',
                        padding: '0 12px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                        outline: 'none',
                        color: 'var(--text-primary)',
                        fontSize: '14px',
                        cursor: 'pointer',
                      }}
                    >
                      {filteredModels.length === 0 ? (
                        <option value="" style={{ background: 'var(--bg-group-row)' }}>
                          无匹配模型
                        </option>
                      ) : (
                        filteredModels.map((modelId) => (
                          <option
                            key={modelId}
                            value={modelId}
                            style={{ background: 'var(--bg-group-row)' }}
                          >
                            {modelId}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                ) : (
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="点击右上角「获取模型」或直接输入，如 gpt-4o-mini"
                    aria-label="模型名称"
                    style={{
                      height: '36px',
                      padding: '0 12px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      outline: 'none',
                      fontSize: '13.5px',
                      color: 'var(--text-primary)',
                      userSelect: 'text',
                    }}
                  />
                )}

                {modelsError ? (
                  <div
                    style={{
                      padding: '7px 10px',
                      borderRadius: '9px',
                      backgroundColor: 'var(--danger-bg)',
                      color: 'var(--danger-text)',
                      fontSize: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <XCircle size={13} style={{ flexShrink: 0 }} />
                    <span>{modelsError}</span>
                  </div>
                ) : null}
              </div>

              <div
                style={{
                  padding: '12px 16px',
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <button
                  type="button"
                  disabled={isTesting}
                  onClick={() => {
                    void handleTestConnection()
                  }}
                  style={{
                    flex: 1,
                    height: '42px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-on-solid)',
                    fontSize: '14px',
                    fontWeight: 600,
                  }}
                >
                  {isTesting ? '测试中…' : '测试连接'}
                </button>

                {testResult ? (
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: '10px',
                      backgroundColor: testResult.ok ? 'var(--success-bg)' : 'var(--danger-bg)',
                      color: testResult.ok ? 'var(--success-text)' : 'var(--danger-text)',
                      fontSize: '12px',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      maxWidth: '48%',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={testResult.message}
                  >
                    {testResult.ok ? <Check size={14} /> : <XCircle size={14} />}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {testResult.message}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          {/* 分组 2：字幕与缓存 */}
          <section>
            <div style={sectionTitleStyle}>字幕与缓存</div>
            <div style={groupCardStyle}>
              <label style={formRowStyle}>
                <span style={labelStyle}>默认翻译语言</span>
                <select
                  value={preferences.targetLanguage}
                  onChange={(e) => onUpdatePreferences({ targetLanguage: e.target.value })}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: 'var(--text-secondary)',
                    fontSize: '14px',
                    textAlign: 'right',
                    cursor: 'pointer',
                  }}
                >
                  <option value="简体中文" style={{ background: 'var(--bg-group-row)' }}>简体中文</option>
                  <option value="繁体中文" style={{ background: 'var(--bg-group-row)' }}>繁体中文</option>
                </select>
              </label>

              <div style={{ ...formRowStyle, borderTop: '1px solid var(--border-subtle)' }}>
                <span style={labelStyle}>优先使用官方中文字幕</span>
                <button
                  type="button"
                  aria-label="优先使用官方中文字幕"
                  className={`yt-switch ${preferences.preferOfficialChinese ? 'is-on' : ''}`}
                  onClick={() =>
                    onUpdatePreferences({
                      preferOfficialChinese: !preferences.preferOfficialChinese,
                    })
                  }
                >
                  <span className="yt-switch-thumb" />
                </button>
              </div>

              <div style={{ ...formRowStyle, borderTop: '1px solid var(--border-subtle)' }}>
                <span style={labelStyle}>本地翻译缓存</span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                  <span
                    style={{
                      fontSize: '13px',
                      color: 'var(--text-secondary)',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {cacheSizeText}
                  </span>
                  <button
                    type="button"
                    onClick={onClearCache}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--danger-bg)',
                      color: 'var(--danger-text)',
                      fontSize: '12px',
                      fontWeight: 600,
                    }}
                  >
                    清理缓存
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 分组 3：精听偏好 */}
          <section>
            <div style={sectionTitleStyle}>精听偏好</div>
            <div style={groupCardStyle}>
              <div style={formRowStyle}>
                <span style={labelStyle}>打开视频自动进入学习分栏</span>
                <button
                  type="button"
                  aria-label="打开视频自动进入学习分栏"
                  className={`yt-switch ${preferences.autoEnterStudy ? 'is-on' : ''}`}
                  onClick={() =>
                    onUpdatePreferences({ autoEnterStudy: !preferences.autoEnterStudy })
                  }
                >
                  <span className="yt-switch-thumb" />
                </button>
              </div>

              <div
                style={{
                  padding: '14px 16px',
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={labelStyle}>单句循环句尾缓冲</span>
                  <span
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      color: 'var(--accent-bright)',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {preferences.loopTailBufferMs}ms
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={500}
                  step={50}
                  value={preferences.loopTailBufferMs}
                  onChange={(e) =>
                    onUpdatePreferences({ loopTailBufferMs: Number(e.target.value) })
                  }
                  aria-label="单句循环句尾缓冲"
                  className="yt-slider"
                />
              </div>
            </div>
          </section>

          {/* 退出登录 / 清除网页数据 */}
          <div style={groupCardStyle}>
            <button
              type="button"
              onClick={() => {
                void handleLogoutClick()
              }}
              style={{
                width: '100%',
                height: '48px',
                color: 'var(--danger-text)',
                fontSize: '14px',
                fontWeight: 500,
              }}
            >
              {confirmLogout ? '再次点击确认清除全部 YouTube 登录态与缓存' : '退出 YouTube 登录 / 清除网页数据'}
            </button>
          </div>

          <div
            style={{
              textAlign: 'center',
              fontSize: '12px',
              color: 'var(--text-dim)',
              paddingTop: '2px',
            }}
          >
            Vocy v{APP_VERSION}
          </div>
        </div>
      </div>
    </div>
  )
}

const sectionTitleStyle = {
  fontSize: '12px',
  fontWeight: 500,
  color: 'var(--text-secondary)',
  paddingLeft: '6px',
  marginBottom: '8px',
}

const groupCardStyle = {
  borderRadius: '16px',
  backgroundColor: 'var(--bg-group-row)',
  border: '1px solid var(--border-subtle)',
  overflow: 'hidden',
}

const formRowStyle = {
  minHeight: '50px',
  padding: '0 16px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '14px',
}

const labelStyle = {
  fontSize: '14px',
  color: 'var(--text-primary)',
  whiteSpace: 'nowrap' as const,
}

const inputStyle = {
  flex: 1,
  minWidth: 0,
  background: 'transparent',
  border: 'none',
  outline: 'none',
  fontSize: '14px',
  color: 'var(--text-secondary)',
  textAlign: 'right' as const,
  userSelect: 'text' as const,
}
