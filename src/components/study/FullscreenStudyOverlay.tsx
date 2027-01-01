import { useCallback, useEffect, useState } from 'react'
import { Eye, FastForward, Pause, Play } from 'lucide-react'
import type { SubtitleCue, SubtitleDisplayMode } from '@/types/subtitle'
import { useLongPressSpeed } from '@/hooks/useLongPressSpeed'
import { StudyTopBar } from './StudyTopBar'
import { ProgressScrubber } from './ProgressScrubber'
import { ListeningControlDock } from './ListeningControlDock'

interface FullscreenStudyOverlayProps {
  title: string
  activeCue: SubtitleCue | null
  displayMode: SubtitleDisplayMode
  peekedCueIds: Set<string>
  currentTime: number
  duration: number
  isPlaying: boolean
  isLooping: boolean
  playbackRate: number
  isHoldSpeedBoosted?: boolean
  isMoreMenuOpen: boolean
  isQualityAdjustMode?: boolean
  onExitQualityAdjustMode?: () => void
  onOpenQuality?: () => void
  onStartHoldSpeed?: () => void
  onEndHoldSpeed?: () => void
  onExpandSidebar: () => void
  onToggleMoreMenu: () => void
  onSeek: (time: number) => void
  onTogglePlay: () => void
  onPrevCue: () => void
  onNextCue: () => void
  onToggleLoop: () => void
  onCycleRate: () => void
  onChangeMode: (mode: SubtitleDisplayMode) => void
  onCycleMode: () => void
  onTogglePeekCue: (cueId: string) => void
}

/**
 * 横/竖屏全屏悬浮字幕与 OSD 叠加层
 * NOTE: 视频播放器本身由 StudyView 单一稳定实例常驻挂载，切换全屏不会销毁重建 iframe，
 * 音画播放进度与当前悬浮字幕可 0ms 无缝延续。
 */
export function FullscreenStudyOverlay({
  title,
  activeCue,
  displayMode,
  peekedCueIds,
  currentTime,
  duration,
  isPlaying,
  isLooping,
  playbackRate,
  isHoldSpeedBoosted = false,
  isMoreMenuOpen,
  isQualityAdjustMode = false,
  onExitQualityAdjustMode,
  onOpenQuality,
  onStartHoldSpeed,
  onEndHoldSpeed,
  onExpandSidebar,
  onToggleMoreMenu,
  onSeek,
  onTogglePlay,
  onPrevCue,
  onNextCue,
  onToggleLoop,
  onCycleRate,
  onChangeMode,
  onCycleMode,
  onTogglePeekCue,
}: FullscreenStudyOverlayProps) {
  // NOTE: 全屏默认收起底部进度条，由用户单击画面呼出 / 再次单击隐藏
  const [osdVisible, setOsdVisible] = useState(false)

  // 打开右上角菜单时确保不遮挡交互
  useEffect(() => {
    if (isMoreMenuOpen) {
      setOsdVisible(true)
    }
  }, [isMoreMenuOpen])

  // 支持 Esc 键优先退出画质调节模式，其次退出全屏回到分栏页
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || isMoreMenuOpen) return
      if (isQualityAdjustMode && onExitQualityAdjustMode) {
        onExitQualityAdjustMode()
        return
      }
      onExpandSidebar()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isMoreMenuOpen, isQualityAdjustMode, onExitQualityAdjustMode, onExpandSidebar])

  const handleToggleOsd = useCallback((): void => {
    setOsdVisible((prev) => !prev)
  }, [])

  const fullscreenGestureHandlers = useLongPressSpeed({
    enabled: !isQualityAdjustMode,
    onStartBoost: () => onStartHoldSpeed?.(),
    onEndBoost: () => onEndHoldSpeed?.(),
    // NOTE: 全屏单击呼出/隐藏底部进度条，双击播放/暂停，长按 2.0x 倍速播放
    onShortTap: handleToggleOsd,
    onDoubleTap: () => onTogglePlay(),
  })

  const handleInteract = (action: () => void): void => {
    action()
  }

  const isPeeked = activeCue ? peekedCueIds.has(activeCue.id) : false
  const maskEnglish =
    (displayMode === 'chineseOnly' || displayMode === 'blind') && !isPeeked
  const maskChinese =
    (displayMode === 'englishOnly' || displayMode === 'blind') && !isPeeked

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 30,
      }}
    >
      {/* 透明轻触层：画质调节模式下穿透给底层播放器，常态单击显隐进度条、双击播停、长按 2.0x 倍速 */}
      <div
        data-testid="fullscreen-gesture-layer"
        {...fullscreenGestureHandlers}
        aria-label="单击显示或隐藏进度条，双击播放或暂停，长按倍速播放"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: isQualityAdjustMode ? 'none' : 'auto',
          cursor: 'pointer',
          userSelect: 'none',
          WebkitTouchCallout: 'none',
          touchAction: 'manipulation',
          backgroundColor: 'transparent',
        }}
      />

      {/* 中央播放/暂停按钮：单点图标立即播停（与手势层同级避免冒泡冲突），单击画面别处无事发生 */}
      {!isQualityAdjustMode && !isHoldSpeedBoosted && (!isPlaying || osdVisible) ? (
        <button
          type="button"
          data-testid="fullscreen-center-play-btn"
          aria-label={isPlaying ? '暂停视频' : '播放视频'}
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            handleInteract(onTogglePlay)
          }}
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: '68px',
            height: '68px',
            borderRadius: '50%',
            backgroundColor: 'rgba(14, 14, 19, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            backdropFilter: 'blur(14px)',
            color: '#f5f5f7',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'auto',
            cursor: 'pointer',
            touchAction: 'manipulation',
            zIndex: 36,
            transition: 'transform 0.12s ease, opacity 0.2s ease',
          }}
        >
          {isPlaying ? (
            <Pause size={28} fill="currentColor" />
          ) : (
            <Play size={28} fill="currentColor" style={{ marginLeft: '3px' }} />
          )}
        </button>
      ) : null}

      {/* 长按 2.0x 倍速提示胶囊 */}
      {isHoldSpeedBoosted && !isQualityAdjustMode ? (
        <div
          data-testid="hold-speed-indicator"
          style={{
            position: 'absolute',
            top: 'calc(22px + var(--safe-top))',
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '7px 16px',
            borderRadius: 'var(--radius-pill)',
            backgroundColor: 'rgba(14, 14, 19, 0.84)',
            border: '1px solid var(--accent-border)',
            backdropFilter: 'blur(16px)',
            color: 'var(--accent-bright)',
            fontSize: '14px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            pointerEvents: 'none',
            zIndex: 42,
            whiteSpace: 'nowrap',
          }}
        >
          <FastForward size={16} />
          <span>2.0x 倍速播放中</span>
        </div>
      ) : null}

      {/* Web 全屏画质调节提示胶囊（允许点击右下角官方 ⚙ 齿轮切画质） */}
      {isQualityAdjustMode ? (
        <div
          data-testid="web-quality-adjust-banner"
          style={{
            position: 'absolute',
            top: 'calc(18px + var(--safe-top))',
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '12px',
            padding: '8px 10px 8px 18px',
            borderRadius: 'var(--radius-pill)',
            backgroundColor: 'var(--bg-popover)',
            border: '1px solid var(--border-popover)',
            backdropFilter: 'blur(20px)',
            boxShadow: 'var(--bg-popover-shadow)',
            pointerEvents: 'auto',
            zIndex: 40,
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{ fontSize: '13.5px', fontWeight: 500, color: 'var(--text-primary)' }}>
            请点击视频右上角 ⚙ 调节画质
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onExitQualityAdjustMode?.()
            }}
            style={{
              height: '30px',
              padding: '0 16px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-on-solid)',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            完成
          </button>
        </div>
      ) : null}

      {/* 顶部悬浮栏：非穿透模式下始终可点（未呼出进度条时柔和淡化），保证随时可点左上角 × 退出全屏或右上角 ⚙ 调画质 */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          paddingTop: 'var(--safe-top)',
          paddingLeft: 'var(--safe-left)',
          paddingRight: 'var(--safe-right)',
          opacity: isQualityAdjustMode ? 0 : osdVisible ? 1 : 0.55,
          pointerEvents: isQualityAdjustMode ? 'none' : 'auto',
          transition: 'opacity 0.24s ease',
          zIndex: 35,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <StudyTopBar
          title={title}
          isSidebarCollapsed
          isPortrait={false}
          isMoreMenuOpen={isMoreMenuOpen}
          floating
          closeLabel="退出全屏"
          isQualityActive={isQualityAdjustMode}
          onClose={onExpandSidebar}
          onOpenQuality={onOpenQuality}
          onToggleSidebar={() => handleInteract(onExpandSidebar)}
          onToggleMoreMenu={onToggleMoreMenu}
        />
      </div>

      {/* 底部悬浮双语字幕胶囊（无字幕模式下隐藏，轻点遮罩可偷看译文） */}
      {activeCue && displayMode !== 'none' ? (
        <div
          data-testid="fullscreen-stage-subtitle"
          style={{
            position: 'absolute',
            left: '50%',
            bottom: isQualityAdjustMode
              ? 'calc(68px + var(--safe-bottom))'
              : osdVisible
                ? 'calc(126px + var(--safe-bottom))'
                : 'calc(28px + var(--safe-bottom))',
            transform: 'translateX(-50%)',
            maxWidth: 'min(82vw, 860px)',
            padding: '12px 24px',
            borderRadius: '18px',
            backgroundColor: 'rgba(14, 14, 19, 0.78)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            backdropFilter: 'blur(16px)',
            textAlign: 'center',
            cursor: displayMode !== 'bilingual' ? 'pointer' : 'default',
            pointerEvents: 'auto',
            transition: 'bottom 0.22s ease',
            zIndex: 34,
          }}
          onClick={(e) => {
            e.stopPropagation()
            if (displayMode !== 'bilingual') {
              onTogglePeekCue(activeCue.id)
            }
          }}
        >
          <div
            className={maskEnglish ? 'subtitle-mask-text' : undefined}
            style={{
              fontSize: '21px',
              fontWeight: 600,
              color: 'var(--accent-bright)',
              lineHeight: 1.38,
              textShadow: '0 1px 10px rgba(0, 0, 0, 0.6)',
            }}
          >
            {activeCue.text}
          </div>
          {activeCue.translation ? (
            <div
              className={maskChinese ? 'subtitle-mask-text' : undefined}
              style={{
                marginTop: '4px',
                fontSize: '17px',
                fontWeight: 500,
                color: '#f5f5f7',
                lineHeight: 1.42,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <span>{activeCue.translation}</span>
              {displayMode !== 'bilingual' && isPeeked ? (
                <Eye size={14} color="var(--accent-bright)" />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 底部悬浮精听控制坞与进度条（OSD，单击呼出 / 再次单击隐藏） */}
      <div
        data-testid="fullscreen-osd-dock"
        style={{
          position: 'absolute',
          left: '50%',
          bottom: 'calc(18px + var(--safe-bottom))',
          transform: 'translateX(-50%)',
          width: 'min(92vw, 760px)',
          padding: '10px 14px 12px',
          borderRadius: '20px',
          backgroundColor: 'var(--bg-popover)',
          border: '1px solid var(--border-popover)',
          backdropFilter: 'blur(22px)',
          boxShadow: 'var(--bg-popover-shadow)',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          opacity: osdVisible && !isQualityAdjustMode ? 1 : 0,
          pointerEvents: osdVisible && !isQualityAdjustMode ? 'auto' : 'none',
          transition: 'opacity 0.24s ease',
          zIndex: 35,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <ProgressScrubber
          currentTime={currentTime}
          duration={duration}
          onSeek={(t) => handleInteract(() => onSeek(t))}
        />
        <ListeningControlDock
          compact
          isPlaying={isPlaying}
          isLooping={isLooping}
          playbackRate={playbackRate}
          isHoldSpeedBoosted={isHoldSpeedBoosted}
          displayMode={displayMode}
          onTogglePlay={() => handleInteract(onTogglePlay)}
          onPrevCue={() => handleInteract(onPrevCue)}
          onNextCue={() => handleInteract(onNextCue)}
          onToggleLoop={() => handleInteract(onToggleLoop)}
          onCycleRate={() => handleInteract(onCycleRate)}
          onChangeMode={(m) => handleInteract(() => onChangeMode(m))}
          onCycleMode={() => handleInteract(onCycleMode)}
        />
      </div>
    </div>
  )
}
