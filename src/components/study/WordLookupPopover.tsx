import { useEffect, useMemo, useState } from 'react'
import { Loader2, Sparkles, Volume2, X } from 'lucide-react'
import type { ApiConfig } from '@/types/subtitle'
import type { PhraseEntry } from '@/services/phrase-matcher'
import {
  fetchDualPhonetics,
  lookupWordLocal,
  lookupWordWithAi,
  lookupWordWithFallback,
  speakWord,
  type AiWordExplanation,
  type WordLookupResult,
} from '@/services/dictionary-service'

export interface WordAnchorRect {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

interface WordLookupPopoverProps {
  word: string
  sentence: string
  anchorRect: WordAnchorRect
  apiConfig: ApiConfig
  targetLanguage: string
  phraseEntry?: PhraseEntry
  onOpenSettings: () => void
  onClose: () => void
}

const POPOVER_WIDTH = 320
const VIEWPORT_MARGIN = 14
const ESTIMATED_HEIGHT = 310

/**
 * 单词与短语/俚语释义浮卡（对齐 Trancy 实机交互并完整适配 5 套主题配色）
 * - 长按单词模式：查询裁剪版 ECDICT 离线分片词库 + 有道双音 + 考试标签
 * - 单击短语/俚语模式：零延迟展示短语分类、中文释义、用法提示、例句与整句朗读
 * - 均支持底部 `AI 释义` 结合当前句语境精讲
 */
export function WordLookupPopover({
  word,
  sentence,
  anchorRect,
  apiConfig,
  targetLanguage,
  phraseEntry,
  onOpenSettings,
  onClose,
}: WordLookupPopoverProps) {
  const isPhraseMode = Boolean(phraseEntry)

  const [entry, setEntry] = useState<WordLookupResult | null>(() =>
    isPhraseMode ? null : lookupWordLocal(word),
  )
  const [isLoadingDict, setIsLoadingDict] = useState(() =>
    isPhraseMode ? false : lookupWordLocal(word)?.source !== 'ecdict',
  )

  const [aiResult, setAiResult] = useState<AiWordExplanation | null>(null)
  const [isLoadingAi, setIsLoadingAi] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)

  useEffect(() => {
    setAiResult(null)
    setAiError(null)
  }, [word, phraseEntry?.id])

  // 单词模式下查询 ECDICT 离线分片词库 → 长尾缓存 → 在线兜底
  useEffect(() => {
    if (isPhraseMode) {
      setIsLoadingDict(false)
      return
    }
    const controller = new AbortController()
    const syncHit = lookupWordLocal(word)
    if (syncHit?.source === 'ecdict') {
      setEntry(syncHit)
      setIsLoadingDict(false)
      return () => controller.abort()
    }

    if (syncHit) {
      setEntry(syncHit)
    }
    setIsLoadingDict(true)
    void lookupWordWithFallback(word, controller.signal).then((result) => {
      if (!controller.signal.aborted) {
        setEntry(result)
        setIsLoadingDict(false)
      }
    })
    return () => controller.abort()
  }, [isPhraseMode, word])

  // 单词模式下静默补全权威英/美双音标，避免切换单词时出现旧请求覆盖新结果
  const targetWord = !isPhraseMode ? entry?.word : undefined
  const shouldFetchDual = Boolean(targetWord && entry?.source !== 'online' && entry?.source !== 'fallback')
  useEffect(() => {
    if (!shouldFetchDual || !targetWord) return
    const controller = new AbortController()
    void fetchDualPhonetics(targetWord, controller.signal).then((dual) => {
      if (controller.signal.aborted || !dual) return
      setEntry((prev) => {
        if (!prev || prev.word !== targetWord) return prev
        const nextUk = dual.ukPhonetic || prev.ukPhonetic || prev.phonetic || undefined
        const nextUs = dual.usPhonetic || prev.usPhonetic || prev.phonetic || undefined
        const nextUkAudio = dual.ukAudioUrl ?? prev.ukAudioUrl
        const nextUsAudio = dual.usAudioUrl ?? prev.usAudioUrl
        if (
          nextUk === prev.ukPhonetic &&
          nextUs === prev.usPhonetic &&
          nextUkAudio === prev.ukAudioUrl &&
          nextUsAudio === prev.usAudioUrl
        ) {
          return prev
        }
        return {
          ...prev,
          ukPhonetic: nextUk,
          usPhonetic: nextUs,
          ukAudioUrl: nextUkAudio,
          usAudioUrl: nextUsAudio,
        }
      })
    })
    return () => controller.abort()
  }, [shouldFetchDual, targetWord])

  // 支持 Esc 关闭
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  // 根据锚点坐标动态计算浮卡位置与指示箭头偏移
  const position = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768
    const width = Math.min(POPOVER_WIDTH, vw - VIEWPORT_MARGIN * 2)

    const anchorCenterX = anchorRect.left + anchorRect.width / 2
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(vw - width - VIEWPORT_MARGIN, anchorCenterX - width / 2),
    )

    const spaceBelow = vh - anchorRect.bottom - VIEWPORT_MARGIN
    const showAbove = spaceBelow < ESTIMATED_HEIGHT && anchorRect.top > ESTIMATED_HEIGHT
    const top = showAbove
      ? Math.max(VIEWPORT_MARGIN, anchorRect.top - ESTIMATED_HEIGHT - 10)
      : Math.min(vh - ESTIMATED_HEIGHT - VIEWPORT_MARGIN, anchorRect.bottom + 10)

    const arrowLeft = Math.max(22, Math.min(width - 22, anchorCenterX - left))

    return { left, top, width, showAbove, arrowLeft }
  }, [anchorRect])

  const displayTitle = phraseEntry?.canonical ?? entry?.word ?? word

  const handleRequestAi = async (): Promise<void> => {
    setIsLoadingAi(true)
    setAiError(null)
    try {
      const result = await lookupWordWithAi({
        apiConfig,
        targetLanguage,
        word: displayTitle,
        sentence,
      })
      setAiResult(result)
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 释义请求失败')
    } finally {
      setIsLoadingAi(false)
    }
  }

  const sourceLabel = phraseEntry
    ? phraseEntry.category
    : entry?.source === 'ecdict'
      ? 'ECDICT 离线词库'
      : entry?.source === 'online'
        ? '在线词典'
        : entry?.source === 'local'
          ? '内置词典'
          : '语境查词'

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
      }}
    >
      <div
        role="dialog"
        aria-label={`${displayTitle} ${isPhraseMode ? '短语释义' : '词典释义'}`}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          left: `${position.left}px`,
          top: `${position.top}px`,
          width: `${position.width}px`,
          maxHeight: '64vh',
          borderRadius: '20px',
          backgroundColor: 'var(--bg-popover)',
          border: '1px solid var(--border-popover)',
          backdropFilter: 'blur(22px)',
          boxShadow: 'var(--bg-popover-shadow)',
          padding: '14px 16px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          overflow: 'visible',
        }}
      >
        {/* 指向单词/短语的小三角箭头 */}
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: `${position.arrowLeft - 7}px`,
            ...(position.showAbove ? { bottom: '-7px' } : { top: '-7px' }),
            width: '14px',
            height: '14px',
            backgroundColor: 'var(--bg-popover)',
            borderLeft: position.showAbove ? 'none' : '1px solid var(--border-popover)',
            borderTop: position.showAbove ? 'none' : '1px solid var(--border-popover)',
            borderRight: position.showAbove ? '1px solid var(--border-popover)' : 'none',
            borderBottom: position.showAbove ? '1px solid var(--border-popover)' : 'none',
            transform: 'rotate(45deg)',
          }}
        />

        {/* 顶部关闭按钮 + 类型/词库来源 + 标题 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭释义卡片"
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                backgroundColor: 'var(--bg-circle-btn)',
                color: 'var(--text-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={15} />
            </button>
            <span
              style={{
                fontSize: '11px',
                fontWeight: isPhraseMode ? 600 : 400,
                color: isPhraseMode ? 'var(--accent-bright)' : 'var(--text-dim)',
                padding: isPhraseMode ? '2px 8px' : 0,
                borderRadius: 'var(--radius-pill)',
                backgroundColor: isPhraseMode ? 'var(--accent-tint-subtle)' : 'transparent',
                border: isPhraseMode ? '1px solid var(--accent-border)' : 'none',
              }}
            >
              {sourceLabel}
            </span>
          </div>

          <div
            style={{
              fontSize: isPhraseMode ? '19px' : '21px',
              fontWeight: 700,
              color: 'var(--text-primary)',
              letterSpacing: '-0.01em',
              lineHeight: 1.25,
              userSelect: 'text',
            }}
          >
            {displayTitle}
          </div>

          {/* 美音 / 英音双真人发音胶囊（有道词典语音优先） */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => speakWord(displayTitle, 'us', entry?.usAudioUrl ?? entry?.audioUrl)}
              aria-label="朗读美式发音"
              style={voicePillStyle}
            >
              <span style={accentBadgeStyle}>US</span>
              {!isPhraseMode && (entry?.usPhonetic || entry?.phonetic) ? (
                <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-secondary)' }}>
                  {entry.usPhonetic || entry.phonetic}
                </span>
              ) : (
                <span style={{ color: 'var(--text-secondary)' }}>美音</span>
              )}
              <Volume2 size={14} color="var(--accent-bright)" />
            </button>

            <button
              type="button"
              onClick={() => speakWord(displayTitle, 'uk', entry?.ukAudioUrl ?? entry?.audioUrl)}
              aria-label="朗读英式发音"
              style={voicePillStyle}
            >
              <span style={accentBadgeStyle}>UK</span>
              {!isPhraseMode && (entry?.ukPhonetic || entry?.phonetic) ? (
                <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-secondary)' }}>
                  {entry.ukPhonetic || entry.phonetic}
                </span>
              ) : (
                <span style={{ color: 'var(--text-secondary)' }}>英音</span>
              )}
              <Volume2 size={14} color="var(--accent-bright)" />
            </button>
          </div>

          {/* 单词模式：考试/核心词标签 */}
          {!isPhraseMode && entry?.tags && entry.tags.length > 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              {entry.tags.map((tag) => (
                <span
                  key={tag}
                  style={{
                    padding: '2px 7px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--accent-tint-subtle)',
                    border: '1px solid var(--accent-border)',
                    color: 'var(--accent-bright)',
                    fontSize: '10.5px',
                    fontWeight: 600,
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {/* 释义主体 */}
        <div
          className="subtle-scroll"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            maxHeight: '190px',
            paddingRight: '2px',
          }}
        >
          {phraseEntry ? (
            <>
              <div
                style={{
                  fontSize: '15px',
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                  lineHeight: 1.5,
                  userSelect: 'text',
                }}
              >
                {phraseEntry.meaning}
              </div>
              {phraseEntry.usageNote ? (
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {phraseEntry.usageNote}
                </div>
              ) : null}
              {phraseEntry.example ? (
                <div
                  style={{
                    marginTop: '2px',
                    padding: '8px 10px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--bg-group-row)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '12px',
                    lineHeight: 1.5,
                    color: 'var(--text-secondary)',
                    userSelect: 'text',
                  }}
                >
                  {phraseEntry.example}
                </div>
              ) : null}
            </>
          ) : isLoadingDict && !entry ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '13px',
                color: 'var(--text-secondary)',
                padding: '8px 0',
              }}
            >
              <Loader2 size={15} className="spin-icon" />
              <span>正在查询词典释义…</span>
            </div>
          ) : (
            entry?.definitions.map((def, idx) => (
              <div
                key={`${def.pos}-${idx}`}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  fontSize: '13.5px',
                  lineHeight: 1.48,
                }}
              >
                <span
                  style={{
                    minWidth: '36px',
                    padding: '2px 6px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--bg-circle-btn)',
                    color: 'var(--text-secondary)',
                    fontSize: '11px',
                    fontWeight: 600,
                    textAlign: 'center',
                    flexShrink: 0,
                    marginTop: '2px',
                  }}
                >
                  {def.pos}
                </span>
                <span style={{ color: 'var(--text-primary)', userSelect: 'text' }}>
                  {def.meaning}
                </span>
              </div>
            ))
          )}

          {!isPhraseMode && entry?.lemmaNote ? (
            <div
              style={{
                marginTop: '2px',
                fontSize: '12px',
                color: 'var(--text-dim)',
              }}
            >
              {entry.lemmaNote}
            </div>
          ) : null}

          {/* AI 语境精讲结果 */}
          {aiResult ? (
            <div
              style={{
                marginTop: '6px',
                padding: '10px 12px',
                borderRadius: '12px',
                backgroundColor: 'var(--accent-tint-subtle)',
                border: '1px solid var(--accent-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                fontSize: '13px',
                lineHeight: 1.5,
              }}
            >
              <div style={{ fontWeight: 600, color: 'var(--accent-bright)' }}>
                当前句语境：{aiResult.contextMeaning}
              </div>
              {aiResult.usageNote ? (
                <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
                  {aiResult.usageNote}
                </div>
              ) : null}
              {aiResult.collocations.length > 0 ? (
                <div style={{ color: 'var(--text-dim)', fontSize: '12px' }}>
                  常见搭配：{aiResult.collocations.join(' · ')}
                </div>
              ) : null}
            </div>
          ) : null}

          {aiError ? (
            <div
              style={{
                marginTop: '4px',
                padding: '8px 10px',
                borderRadius: '10px',
                backgroundColor: 'var(--danger-tint)',
                color: 'var(--danger-text)',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <span>{aiError}</span>
              {aiError.includes('API Key') ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onOpenSettings()
                  }}
                  style={{
                    color: 'var(--accent-bright)',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                  }}
                >
                  去设置
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* 底部通栏 AI 释义按钮 */}
        <button
          type="button"
          disabled={isLoadingAi}
          onClick={() => {
            void handleRequestAi()
          }}
          style={{
            height: '40px',
            borderRadius: '12px',
            backgroundColor: 'var(--bg-circle-btn)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
            fontSize: '13.5px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '7px',
            flexShrink: 0,
          }}
        >
          {isLoadingAi ? (
            <Loader2 size={15} className="spin-icon" color="var(--accent-bright)" />
          ) : (
            <Sparkles size={15} color="var(--accent-bright)" />
          )}
          <span>{isLoadingAi ? '正在生成语境释义…' : aiResult ? '重新生成 AI 释义' : 'AI 释义'}</span>
        </button>
      </div>
    </div>
  )
}

const voicePillStyle = {
  height: '28px',
  padding: '0 10px 0 4px',
  borderRadius: 'var(--radius-pill)',
  backgroundColor: 'var(--bg-group-row)',
  border: '1px solid var(--border-subtle)',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  color: 'var(--text-primary)',
  fontSize: '12px',
}

const accentBadgeStyle = {
  padding: '2px 7px',
  borderRadius: 'var(--radius-pill)',
  backgroundColor: 'var(--bg-circle-btn)',
  fontSize: '11px',
  fontWeight: 600,
  color: 'var(--text-secondary)',
}
