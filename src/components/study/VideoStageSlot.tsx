import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { YouTubeStage } from 'capacitor-youtube-stage'
import { Eye, FastForward, Maximize2, Pause, Play, Settings, Volume2, VolumeX, WifiOff } from 'lucide-react'
import type { NativeStageLayer } from 'capacitor-youtube-stage'
import type { SubtitleCue, SubtitleDisplayMode } from '@/types/subtitle'
import { useLongPressSpeed } from '@/hooks/useLongPressSpeed'
import {
  YouTubeIframePlayer,
  type WebPlaybackSnapshot,
  type WebYouTubeController,
} from './YouTubeIframePlayer'

interface VideoStageSlotProps {
  videoId: string | null
  videoTitle: string
  isPlaying: boolean
  isMuted?: boolean
  isHoldSpeedBoosted?: boolean
  isFullscreen: boolean
  isQualityAdjustMode?: boolean
  cornerRadius: number
  loadError: string | null
  layer: NativeStageLayer
  activeCue?: SubtitleCue | null
  displayMode?: SubtitleDisplayMode
  peekedCueIds?: Set<string>
  onTogglePeekCue?: (cueId: string) => void
  onTogglePlay?: () => void
  onToggleMute?: () => void
  onStartHoldSpeed?: () => void
  onEndHoldSpeed?: () => void
  onToggleQualityAdjust?: () => void
  onEnterFullscreen?: () => void
  onRetry: () => void
  onTapStage?: () => void
  onWebControllerReady?: (controller: WebYouTubeController | null) => void
  onWebPlaybackChange?: (snapshot: WebPlaybackSnapshot) => void
  onWebError?: (message: string) => void
}

const REAL_YT_ID_REGEX = /^[A-Za-z0-9_-]{11}$/

/**
 * 视频播放器舞台槽位
 * - 非全屏（横屏分栏 / 竖屏小窗）：屏蔽官方全屏按钮与官方控件，叠加本应用悬浮字幕 + 轻触播放/暂停 + 右下角自定义全屏按钮（直达本应用全屏悬浮字幕页）
 * - 全屏态：透明轻触层配合 FullscreenStudyOverlay 显示全屏悬浮字幕与自动淡出 OSD
 */
export function VideoStageSlot({
  videoId,
  videoTitle,
  isPlaying,
  isMuted = false,
  isHoldSpeedBoosted = false,
  isFullscreen,
  isQualityAdjustMode = false,
  cornerRadius,
  loadError,
  layer,
  activeCue = null,
  displayMode = 'bilingual',
  peekedCueIds,
  onTogglePeekCue,
  onTogglePlay,
  onToggleMute,
  onStartHoldSpeed,
  onEndHoldSpeed,
  onToggleQualityAdjust,
  onEnterFullscreen,
  onRetry,
  onTapStage,
  onWebControllerReady,
  onWebPlaybackChange,
  onWebError,
}: VideoStageSlotProps) {
  const isNative = Capacitor.isNativePlatform()
  const slotRef = useRef<HTMLDivElement | null>(null)
  const [isStageHovered, setIsStageHovered] = useState(false)
  const [isTouchPrimary, setIsTouchPrimary] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(hover: none)').matches
      : false,
  )
  const useRealWebIframe = !isNative && Boolean(videoId && REAL_YT_ID_REGEX.test(videoId))
  const isWebQualityPenetration = !isNative && useRealWebIframe && isQualityAdjustMode

  const stageGestureHandlers = useLongPressSpeed({
    enabled: !isFullscreen && !isWebQualityPenetration && !loadError,
    onStartBoost: () => onStartHoldSpeed?.(),
    onEndBoost: () => onEndHoldSpeed?.(),
    // NOTE: 单击画面无事发生，双击切换暂停/播放，长按 2.0x 倍速播放
    onDoubleTap: () => onTogglePlay?.(),
  })

  useEffect(() => {
    if (!isNative) return
    const el = slotRef.current
    if (!el) return

    void YouTubeStage.setCleanPlayerMode({ enabled: true })

    const syncFrame = (): void => {
      const rect = el.getBoundingClientRect()
      void YouTubeStage.updateFrame({
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
        cornerRadius,
        visible: !loadError,
        layer,
      })
    }

    syncFrame()
    const rafId = window.requestAnimationFrame(syncFrame)
    const delayedTimer = window.setTimeout(syncFrame, 120)
    const observer = new ResizeObserver(syncFrame)
    observer.observe(el)
    window.addEventListener('resize', syncFrame)
    window.addEventListener('orientationchange', syncFrame)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(delayedTimer)
      observer.disconnect()
      window.removeEventListener('resize', syncFrame)
      window.removeEventListener('orientationchange', syncFrame)
    }
  }, [cornerRadius, isNative, layer, loadError])

  const isPeeked = activeCue && peekedCueIds ? peekedCueIds.has(activeCue.id) : false
  const maskEnglish =
    (displayMode === 'chineseOnly' || displayMode === 'blind') && !isPeeked
  const maskChinese =
    (displayMode === 'englishOnly' || displayMode === 'blind') && !isPeeked

  return (
    <div
      ref={slotRef}
      onClick={!useRealWebIframe ? onTapStage : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType === 'touch') setIsTouchPrimary(true)
        else if (e.pointerType === 'mouse') setIsStageHovered(true)
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'touch') setIsTouchPrimary(true)
        else if (e.pointerType === 'mouse') setIsStageHovered(true)
      }}
      onMouseEnter={() => setIsStageHovered(true)}
      onMouseMove={() => setIsStageHovered(true)}
      onMouseLeave={() => setIsStageHovered(false)}
      style={{
        width: '100%',
        height: '100%',
        borderRadius: isFullscreen ? 0 : `${cornerRadius}px`,
        overflow: 'hidden',
        position: 'relative',
        backgroundColor: isNative && !loadError ? 'transparent' : '#000000',
        border: isFullscreen ? 'none' : '1px solid var(--border-hairline)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {loadError ? (
        <div
          style={{
            textAlign: 'center',
            padding: '24px',
            maxWidth: '380px',
            color: '#f5f5f7',
          }}
        >
          <WifiOff size={32} color="#f5f5f7" style={{ marginBottom: '12px' }} />
          <div style={{ fontSize: '16px', fontWeight: 600, marginBottom: '6px' }}>
            视频加载失败
          </div>
          <div
            style={{
              fontSize: '13px',
              color: 'rgba(245, 245, 247, 0.72)',
              lineHeight: 1.5,
              marginBottom: '18px',
            }}
          >
            {loadError}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onRetry()
            }}
            style={{
              padding: '8px 26px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-on-solid)',
              fontSize: '14px',
              fontWeight: 600,
            }}
          >
            重试
          </button>
        </div>
      ) : (
        <>
          {useRealWebIframe && videoId ? (
            <YouTubeIframePlayer
              videoId={videoId}
              onControllerReady={onWebControllerReady}
              onPlaybackChange={onWebPlaybackChange}
              onError={onWebError}
            />
          ) : !isNative ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'var(--bg-stage-gradient)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '24px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '15px', fontWeight: 600, color: 'rgba(245, 245, 247, 0.92)' }}>
                {videoTitle || '等待选择 YouTube 视频'}
              </div>
              <div style={{ marginTop: '8px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                {isPlaying ? '准备播放中…' : '已暂停'}
              </div>
            </div>
          ) : null}

          {/* 全屏模式：透明轻触捕获层，用于唤出/自动隐藏悬浮 OSD 控制条 */}
          {isFullscreen && onTapStage ? (
            <div
              onClick={onTapStage}
              onDoubleClick={(e) => e.preventDefault()}
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: 'transparent',
                cursor: 'pointer',
              }}
            />
          ) : null}

          {/* 非全屏小窗模式：常态启用长按 2.0x 倍速手势层；Web 画质调节穿透模式下撤掉手势层以直达右下角 ⚙ */}
          {!isFullscreen ? (
            <>
              {!isWebQualityPenetration ? (
                <div
                  data-testid="video-stage-gesture-layer"
                  {...stageGestureHandlers}
                  aria-label={isPlaying ? '双击暂停视频，长按倍速播放' : '双击播放视频，长按倍速播放'}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundColor: 'transparent',
                    cursor: 'pointer',
                    userSelect: 'none',
                    WebkitTouchCallout: 'none',
                    touchAction: 'manipulation',
                    zIndex: 8,
                  }}
                />
              ) : (
                <div
                  data-testid="web-quality-adjust-banner"
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    top: '10px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '6px 8px 6px 14px',
                    borderRadius: 'var(--radius-pill)',
                    backgroundColor: 'var(--bg-popover)',
                    border: '1px solid var(--border-popover)',
                    backdropFilter: 'blur(18px)',
                    boxShadow: 'var(--bg-popover-shadow)',
                    zIndex: 18,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--text-primary)' }}>
                    请点击右上角 ⚙ 调节画质
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onToggleQualityAdjust?.()
                    }}
                    style={{
                      height: '26px',
                      padding: '0 12px',
                      borderRadius: 'var(--radius-pill)',
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-on-solid)',
                      fontSize: '12px',
                      fontWeight: 600,
                    }}
                  >
                    完成
                  </button>
                </div>
              )}

              {/* 中央播放/暂停按钮：常驻挂载且可独立点击（避免播放态卸载或触屏无 hover 导致点不到），单击画面别处无事发生 */}
              {!isWebQualityPenetration && !isHoldSpeedBoosted ? (
                <button
                  type="button"
                  data-testid="stage-center-play-btn"
                  aria-label={isPlaying ? '暂停视频' : '播放视频'}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'touch') setIsTouchPrimary(true)
                    e.stopPropagation()
                  }}
                  onDoubleClick={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation()
                    onTogglePlay?.()
                  }}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: '58px',
                    height: '58px',
                    borderRadius: '50%',
                    backgroundColor: 'rgba(14, 14, 19, 0.72)',
                    border: '1px solid rgba(255, 255, 255, 0.18)',
                    backdropFilter: 'blur(12px)',
                    color: '#f5f5f7',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'auto',
                    cursor: 'pointer',
                    touchAction: 'manipulation',
                    opacity: !isPlaying || isStageHovered ? 1 : isTouchPrimary ? 0.35 : 0,
                    zIndex: 13,
                    transition: 'opacity 0.16s ease, transform 0.12s ease, background-color 0.14s ease',
                  }}
                >
                  {isPlaying ? (
                    <Pause size={24} fill="currentColor" />
                  ) : (
                    <Play size={24} fill="currentColor" style={{ marginLeft: '3px' }} />
                  )}
                </button>
              ) : null}

              {/* 长按 2.0x 倍速提示胶囊 */}
              {isHoldSpeedBoosted ? (
                <div
                  data-testid="hold-speed-indicator"
                  style={{
                    position: 'absolute',
                    top: '14px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    padding: '6px 14px',
                    borderRadius: 'var(--radius-pill)',
                    backgroundColor: 'rgba(14, 14, 19, 0.82)',
                    border: '1px solid var(--accent-border)',
                    backdropFilter: 'blur(14px)',
                    color: 'var(--accent-bright)',
                    fontSize: '13px',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    pointerEvents: 'none',
                    zIndex: 16,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <FastForward size={15} />
                  <span>2.0x 倍速播放中</span>
                </div>
              ) : null}

              {/* 非全屏视频小窗底部悬浮字幕胶囊（无字幕模式下隐藏，画质穿透调节时抬高至 54px 避开底部控制栏） */}
              {activeCue && displayMode !== 'none' ? (
                <div
                  data-testid="inline-stage-subtitle"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (displayMode !== 'bilingual' && onTogglePeekCue) {
                      onTogglePeekCue(activeCue.id)
                    }
                  }}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    bottom: isWebQualityPenetration ? '54px' : '12px',
                    transform: 'translateX(-50%)',
                    maxWidth: 'calc(100% - 108px)',
                    padding: '6px 14px',
                    borderRadius: '12px',
                    backgroundColor: 'rgba(12, 12, 16, 0.78)',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    backdropFilter: 'blur(12px)',
                    textAlign: 'center',
                    cursor: displayMode !== 'bilingual' ? 'pointer' : 'default',
                    zIndex: 12,
                  }}
                >
                  <div
                    className={maskEnglish ? 'subtitle-mask-text' : undefined}
                    style={{
                      fontSize: '14px',
                      fontWeight: 600,
                      color: 'var(--accent-bright)',
                      lineHeight: 1.35,
                      textShadow: '0 1px 6px rgba(0, 0, 0, 0.6)',
                    }}
                  >
                    {activeCue.text}
                  </div>
                  {activeCue.translation ? (
                    <div
                      className={maskChinese ? 'subtitle-mask-text' : undefined}
                      style={{
                        marginTop: '2px',
                        fontSize: '12.5px',
                        fontWeight: 500,
                        color: '#f5f5f7',
                        lineHeight: 1.35,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <span>{activeCue.translation}</span>
                      {displayMode !== 'bilingual' && isPeeked ? (
                        <Eye size={12} color="var(--accent-bright)" />
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* 右上角画质调节按钮（Web 端进入 ⚙ 穿透模式，iPad 原生端直达画质子面板） */}
              {!isWebQualityPenetration && onToggleQualityAdjust ? (
                <div
                  style={{
                    position: 'absolute',
                    top: '10px',
                    right: '10px',
                    zIndex: 14,
                  }}
                >
                  <button
                    type="button"
                    aria-label="调节视频画质"
                    title="调节视频画质"
                    onClick={(e) => {
                      e.stopPropagation()
                      onToggleQualityAdjust()
                    }}
                    style={stageCornerBtnStyle}
                  >
                    <Settings size={15} />
                  </button>
                </div>
              ) : null}

              {/* 右下角自定义按钮（静音 / 进入本应用全屏悬浮字幕页） */}
              <div
                style={{
                  position: 'absolute',
                  right: '10px',
                  bottom: isWebQualityPenetration ? '54px' : '10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  zIndex: 14,
                }}
              >
                {onToggleMute && !isWebQualityPenetration ? (
                  <button
                    type="button"
                    aria-label={isMuted ? '取消静音' : '静音'}
                    title={isMuted ? '取消静音' : '静音'}
                    onClick={(e) => {
                      e.stopPropagation()
                      onToggleMute()
                    }}
                    style={stageCornerBtnStyle}
                  >
                    {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  </button>
                ) : null}
                {onEnterFullscreen ? (
                  <button
                    type="button"
                    aria-label="进入全屏悬浮字幕播放"
                    title="进入全屏悬浮字幕播放"
                    onClick={(e) => {
                      e.stopPropagation()
                      onEnterFullscreen()
                    }}
                    style={stageCornerBtnStyle}
                  >
                    <Maximize2 size={15} />
                  </button>
                ) : null}
              </div>
            </>
          ) : null}
        </>
      )}
    </div>
  )
}

const stageCornerBtnStyle = {
  width: '34px',
  height: '34px',
  borderRadius: '50%',
  backgroundColor: 'rgba(14, 14, 19, 0.72)',
  border: '1px solid rgba(255, 255, 255, 0.14)',
  backdropFilter: 'blur(10px)',
  color: '#f5f5f7',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
}
