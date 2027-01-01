import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { CaptionsOff, Eye, EyeOff, Repeat1, Sparkles } from 'lucide-react'
import type { SubtitleCue, SubtitleDisplayMode } from '@/types/subtitle'
import { formatTimestamp } from '@/services/url-validator'
import { tokenizeEnglishText } from '@/services/word-tokenizer'
import {
  segmentSubtitleWithPhrases,
  type PhraseEntry,
} from '@/services/phrase-matcher'
import type { WordAnchorRect } from './WordLookupPopover'

export interface WordLongPressPayload {
  word: string
  cue: SubtitleCue
  anchorRect: WordAnchorRect
}

export interface PhraseClickPayload {
  matchedText: string
  entry: PhraseEntry
  cue: SubtitleCue
  anchorRect: WordAnchorRect
}

interface TranscriptPanelProps {
  cues: SubtitleCue[]
  activeIndex: number
  displayMode: SubtitleDisplayMode
  peekedCueIds: Set<string>
  selectedLookupWord?: { cueId: string; word: string } | null
  selectedLookupPhrase?: { cueId: string; phraseId: string } | null
  isLooping: boolean
  loopedCueId?: string | null
  isTranslating: boolean
  translationError: string | null
  autoFollowScroll: boolean
  onSeekToCue: (cue: SubtitleCue) => void
  onTogglePeekCue: (cueId: string) => void
  onWordLongPress: (payload: WordLongPressPayload) => void
  onPhraseClick: (payload: PhraseClickPayload) => void
  onToggleLoop: () => void
  onToggleLoopCue?: (cue: SubtitleCue) => void
  onRestoreBilingual?: () => void
  onRetryTranslate: () => void
}

const WINDOW_BUFFER = 18
const LONG_PRESS_MS = 380
const MOVE_CANCEL_THRESHOLD_PX = 8

/**
 * 右侧（或竖屏下方）通透无边框双语台词本
 * - 单击普通文字：立即跳转到对应时刻并播放
 * - 单击带下划线的常见短语/俚语：直接弹出短语释义浮卡（不误跳转）
 * - 长按任意英文单词（含短语内部单词）：弹出 ECDICT 离线词典浮卡
 */
export function TranscriptPanel({
  cues,
  activeIndex,
  displayMode,
  peekedCueIds,
  selectedLookupWord = null,
  selectedLookupPhrase = null,
  isLooping,
  loopedCueId = null,
  isTranslating,
  translationError,
  autoFollowScroll,
  onSeekToCue,
  onTogglePeekCue,
  onWordLongPress,
  onPhraseClick,
  onToggleLoop,
  onToggleLoopCue,
  onRestoreBilingual,
  onRetryTranslate,
}: TranscriptPanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const activeItemRef = useRef<HTMLDivElement | null>(null)
  const [userPausedFollow, setUserPausedFollow] = useState(false)
  const programmaticScrollRef = useRef(false)

  // 长按查词计时器与防误触标记
  const longPressTimerRef = useRef<number | null>(null)
  const pressStartPointRef = useRef<{ x: number; y: number } | null>(null)
  const suppressNextClickRef = useRef(false)

  const cancelLongPress = (): void => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    pressStartPointRef.current = null
  }

  useEffect(() => cancelLongPress, [])

  const startWordLongPress = (
    event: PointerEvent<HTMLSpanElement>,
    word: string,
    cue: SubtitleCue,
  ): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    cancelLongPress()

    const targetEl = event.currentTarget
    pressStartPointRef.current = { x: event.clientX, y: event.clientY }

    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null
      suppressNextClickRef.current = true
      const rect = targetEl.getBoundingClientRect()
      onWordLongPress({
        word,
        cue,
        anchorRect: {
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height,
        },
      })
    }, LONG_PRESS_MS)
  }

  const handleWordPointerMove = (event: PointerEvent<HTMLSpanElement>): void => {
    const start = pressStartPointRef.current
    if (!start || longPressTimerRef.current === null) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.hypot(dx, dy) > MOVE_CANCEL_THRESHOLD_PX) {
      cancelLongPress()
    }
  }

  const { visibleStart, visibleEnd } = useMemo(() => {
    if (cues.length <= 80) {
      return { visibleStart: 0, visibleEnd: cues.length }
    }
    const anchor = Math.max(0, activeIndex)
    return {
      visibleStart: Math.max(0, anchor - WINDOW_BUFFER),
      visibleEnd: Math.min(cues.length, anchor + WINDOW_BUFFER + 1),
    }
  }, [activeIndex, cues.length])

  const visibleCues = useMemo(
    () => cues.slice(visibleStart, visibleEnd),
    [cues, visibleEnd, visibleStart],
  )

  useEffect(() => {
    if (!autoFollowScroll || userPausedFollow || activeIndex < 0) return
    const target = activeItemRef.current
    if (!target) return
    programmaticScrollRef.current = true
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    window.setTimeout(() => {
      programmaticScrollRef.current = false
    }, 350)
  }, [activeIndex, autoFollowScroll, userPausedFollow])

  const handleScroll = (): void => {
    cancelLongPress()
    if (programmaticScrollRef.current) return
    if (!userPausedFollow && autoFollowScroll) {
      setUserPausedFollow(true)
    }
  }

  const handleJumpBackToActive = (): void => {
    setUserPausedFollow(false)
    activeItemRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const renderWordTokens = (text: string, cue: SubtitleCue, keyPrefix: string) => {
    const tokens = tokenizeEnglishText(text)
    return tokens.map((token, tokenIdx) => {
      if (!token.isWord) {
        return <span key={`${keyPrefix}-sep-${tokenIdx}`}>{token.text}</span>
      }
      const isSelectedWord =
        selectedLookupWord?.cueId === cue.id && selectedLookupWord?.word === token.normalized
      return (
        <span
          key={`${keyPrefix}-w-${tokenIdx}`}
          className={`transcript-word ${isSelectedWord ? 'is-selected' : ''}`}
          data-word={token.normalized}
          onPointerDown={(e) => startWordLongPress(e, token.normalized, cue)}
          onPointerMove={handleWordPointerMove}
          onPointerUp={cancelLongPress}
          onPointerCancel={cancelLongPress}
          onPointerLeave={cancelLongPress}
          onContextMenu={(e) => e.preventDefault()}
        >
          {token.text}
        </span>
      )
    })
  }

  return (
    <section
      style={{
        height: '100%',
        minHeight: 0,
        borderRadius: 'var(--radius-panel)',
        backgroundColor: 'var(--bg-panel)',
        border: '1px solid var(--border-hairline)',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {isTranslating || translationError ? (
        <div
          style={{
            padding: '10px 18px',
            borderBottom: '1px solid var(--border-hairline)',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            color: translationError ? 'var(--danger-text)' : 'var(--accent-bright)',
            backgroundColor: translationError ? 'var(--danger-tint)' : 'var(--accent-tint-subtle)',
            flexShrink: 0,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Sparkles size={13} />
            {translationError ?? '正在优先翻译当前进度附近的字幕…'}
          </span>
          {translationError ? (
            <button
              type="button"
              onClick={onRetryTranslate}
              style={{
                color: 'var(--accent-bright)',
                fontWeight: 600,
                fontSize: '12px',
                whiteSpace: 'nowrap',
              }}
            >
              重试
            </button>
          ) : null}
        </div>
      ) : null}

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="subtle-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          padding: '20px 22px 48px',
        }}
      >
        {displayMode === 'none' ? (
          <div
            data-testid="transcript-no-subtitle-state"
            style={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-dim)',
              textAlign: 'center',
              gap: '10px',
              padding: '24px',
            }}
          >
            <CaptionsOff size={28} color="var(--text-dim)" />
            <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              无字幕模式
            </span>
            <span style={{ fontSize: '12.5px', lineHeight: 1.5 }}>
              已隐藏画面悬浮字幕与台词本，专注原声观看
            </span>
            {onRestoreBilingual ? (
              <button
                type="button"
                onClick={onRestoreBilingual}
                style={{
                  marginTop: '6px',
                  height: '34px',
                  padding: '0 18px',
                  borderRadius: 'var(--radius-pill)',
                  backgroundColor: 'var(--accent-tint-medium)',
                  border: '1px solid var(--accent-border)',
                  color: 'var(--accent-bright)',
                  fontSize: '13px',
                  fontWeight: 600,
                }}
              >
                恢复双语字幕
              </button>
            ) : null}
          </div>
        ) : cues.length === 0 ? (
          <div
            style={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-dim)',
              textAlign: 'center',
              gap: '8px',
              fontSize: '14px',
            }}
          >
            <span>等待加载当前视频字幕…</span>
            <span style={{ fontSize: '12px' }}>
              若该视频暂无可用字幕，可在右上角菜单切换字幕轨道。
            </span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {visibleStart > 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--text-dim)', textAlign: 'center' }}>
                已折叠前 {visibleStart} 句，点击任意位置自动定位
              </div>
            ) : null}

            {visibleCues.map((cue, localIdx) => {
              const globalIdx = visibleStart + localIdx
              const isActive = globalIdx === activeIndex
              const isThisCueLooping = isLooping && (!loopedCueId || loopedCueId === cue.id)
              const isPeeked = peekedCueIds.has(cue.id)

              const maskEnglish =
                (displayMode === 'chineseOnly' || displayMode === 'blind') && !isPeeked
              const maskChinese =
                (displayMode === 'englishOnly' || displayMode === 'blind') && !isPeeked
              const hasAnyMaskOption = displayMode !== 'bilingual'

              const phraseSegments = !maskEnglish ? segmentSubtitleWithPhrases(cue.text) : []

              return (
                <div
                  key={cue.id}
                  data-cue-id={cue.id}
                  className="transcript-cue-row"
                  ref={isActive ? activeItemRef : undefined}
                  onClick={() => {
                    if (suppressNextClickRef.current) {
                      suppressNextClickRef.current = false
                      return
                    }
                    setUserPausedFollow(false)
                    onSeekToCue(cue)
                  }}
                  style={{
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  {isActive ? (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: '2px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '12px',
                          color: 'var(--text-secondary)',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatTimestamp(cue.startTime, true)}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <button
                          type="button"
                          aria-label={isThisCueLooping ? '关闭单句循环' : '循环本行字幕'}
                          onClick={(e) => {
                            e.stopPropagation()
                            if (onToggleLoopCue) {
                              onToggleLoopCue(cue)
                            } else {
                              onToggleLoop()
                            }
                          }}
                          style={{
                            color: isThisCueLooping ? 'var(--accent-bright)' : 'var(--text-secondary)',
                            backgroundColor: isThisCueLooping ? 'var(--accent-tint-medium)' : 'transparent',
                            border: isThisCueLooping ? '1px solid var(--accent-border)' : '1px solid transparent',
                            borderRadius: 'var(--radius-pill)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: isThisCueLooping ? '2px 8px' : '2px 4px',
                            fontSize: '11px',
                            fontWeight: 600,
                          }}
                        >
                          <Repeat1 size={14} />
                          {isThisCueLooping ? (
                            <span data-testid="active-line-loop-badge">循环本行</span>
                          ) : null}
                        </button>
                        {hasAnyMaskOption ? (
                          <button
                            type="button"
                            aria-label={isPeeked ? '隐藏译文' : '偷看译文'}
                            onClick={(e) => {
                              e.stopPropagation()
                              onTogglePeekCue(cue.id)
                            }}
                            style={{
                              color: isPeeked ? 'var(--accent-bright)' : 'var(--text-secondary)',
                              display: 'inline-flex',
                              padding: '2px',
                            }}
                          >
                            {isPeeked ? <Eye size={15} /> : <EyeOff size={15} />}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {/* 英文原文行：下划线短语单击直出释义，单词长按查 ECDICT */}
                  <div
                    onClick={(e) => {
                      if (suppressNextClickRef.current) {
                        e.stopPropagation()
                        suppressNextClickRef.current = false
                        return
                      }
                      if (
                        maskEnglish ||
                        (hasAnyMaskOption && isPeeked && displayMode === 'chineseOnly')
                      ) {
                        e.stopPropagation()
                        onTogglePeekCue(cue.id)
                      }
                    }}
                    style={{
                      fontSize: isActive ? '17px' : '15px',
                      fontWeight: isActive ? 600 : 400,
                      lineHeight: 1.54,
                      color: isActive ? 'var(--accent-bright)' : 'var(--text-secondary)',
                    }}
                  >
                    {maskEnglish ? (
                      <span className="subtitle-mask-bar" title="轻点显示英文原文">
                        {cue.text}
                      </span>
                    ) : (
                      phraseSegments.map((seg, segIdx) => {
                        if (seg.kind === 'plain') {
                          return (
                            <span key={`seg-${segIdx}`}>
                              {renderWordTokens(seg.text, cue, `s${segIdx}`)}
                            </span>
                          )
                        }

                        const isSelectedPhrase =
                          selectedLookupPhrase?.cueId === cue.id &&
                          selectedLookupPhrase?.phraseId === seg.entry.id

                        return (
                          <span
                            key={`ph-${segIdx}`}
                            className={`transcript-phrase ${isSelectedPhrase ? 'is-selected' : ''}`}
                            data-phrase={seg.entry.id}
                            title={`${seg.entry.category}：点击查看释义`}
                            onClick={(e) => {
                              e.stopPropagation()
                              if (suppressNextClickRef.current) {
                                suppressNextClickRef.current = false
                                return
                              }
                              const rect = e.currentTarget.getBoundingClientRect()
                              onPhraseClick({
                                matchedText: seg.text,
                                entry: seg.entry,
                                cue,
                                anchorRect: {
                                  left: rect.left,
                                  top: rect.top,
                                  right: rect.right,
                                  bottom: rect.bottom,
                                  width: rect.width,
                                  height: rect.height,
                                },
                              })
                            }}
                          >
                            {renderWordTokens(seg.text, cue, `p${segIdx}`)}
                          </span>
                        )
                      })
                    )}
                  </div>

                  {/* 中文译文行 */}
                  <div
                    onClick={(e) => {
                      if (
                        maskChinese ||
                        (hasAnyMaskOption && isPeeked && displayMode !== 'chineseOnly')
                      ) {
                        e.stopPropagation()
                        onTogglePeekCue(cue.id)
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      fontSize: isActive ? '15px' : '14px',
                      lineHeight: 1.5,
                      color: isActive ? 'var(--text-primary)' : 'var(--text-dim)',
                    }}
                  >
                    {maskChinese ? (
                      <span className="subtitle-mask-bar" title="轻点偷看中文译文">
                        {cue.translation ?? '翻译中…'}
                      </span>
                    ) : (
                      <>
                        <span>{cue.translation ?? (isTranslating ? '翻译中…' : '')}</span>
                        {hasAnyMaskOption && isPeeked ? (
                          <Eye
                            size={14}
                            color="var(--accent-bright)"
                            style={{ flexShrink: 0, opacity: 0.9 }}
                          />
                        ) : null}
                      </>
                    )}
                  </div>
                </div>
              )
            })}

            {visibleEnd < cues.length ? (
              <div style={{ fontSize: '12px', color: 'var(--text-dim)', textAlign: 'center' }}>
                后方还有 {cues.length - visibleEnd} 句随播放自动加载
              </div>
            ) : null}
          </div>
        )}
      </div>

      {userPausedFollow && cues.length > 0 && displayMode !== 'none' ? (
        <button
          type="button"
          onClick={handleJumpBackToActive}
          style={{
            position: 'absolute',
            right: '16px',
            bottom: '16px',
            padding: '7px 14px',
            borderRadius: 'var(--radius-pill)',
            backgroundColor: 'var(--bg-popover)',
            border: '1px solid var(--border-popover)',
            color: 'var(--accent-bright)',
            fontSize: '12px',
            fontWeight: 600,
            backdropFilter: 'blur(12px)',
            boxShadow: 'var(--bg-popover-shadow)',
          }}
        >
          回到当前句
        </button>
      ) : null}
    </section>
  )
}
