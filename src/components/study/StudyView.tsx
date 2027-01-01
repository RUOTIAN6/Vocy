import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { Capacitor } from '@capacitor/core'
import type {
  ApiConfig,
  CaptionTrack,
  SubtitleCue,
  SubtitleDisplayMode,
  ThemeId,
  TranslationSource,
} from '@/types/subtitle'
import type { VideoQualityOption } from '@/services/video-quality'
import { StudyTopBar } from './StudyTopBar'
import { VideoStageSlot } from './VideoStageSlot'
import type { WebPlaybackSnapshot, WebYouTubeController } from './YouTubeIframePlayer'
import { ProgressScrubber } from './ProgressScrubber'
import { ListeningControlDock } from './ListeningControlDock'
import {
  TranscriptPanel,
  type PhraseClickPayload,
  type WordLongPressPayload,
} from './TranscriptPanel'
import { MoreMenuPopover } from './MoreMenuPopover'
import { FullscreenStudyOverlay } from './FullscreenStudyOverlay'
import { WordLookupPopover } from './WordLookupPopover'

interface StudyViewProps {
  videoId: string | null
  title: string
  cues: SubtitleCue[]
  tracks: CaptionTrack[]
  selectedTrackLang: string
  activeIndex: number
  activeCue: SubtitleCue | null
  currentTime: number
  duration: number
  isPlaying: boolean
  isMuted: boolean
  isLooping: boolean
  loopedCueId?: string | null
  playbackRate: number
  isHoldSpeedBoosted: boolean
  loadError: string | null
  preferredQuality: string
  currentQuality: string
  currentQualityLabel: string
  availableQualities: VideoQualityOption[]
  displayMode: SubtitleDisplayMode
  peekedCueIds: Set<string>
  translationSource: TranslationSource
  hasOfficialTranslations: boolean
  isTranslating: boolean
  translationError: string | null
  autoFollowScroll: boolean
  theme: ThemeId
  apiConfig: ApiConfig
  targetLanguage: string
  isPortrait: boolean
  isFullscreenCinema: boolean
  isSidebarCollapsed: boolean
  splitRatio: number
  isSettingsOpen: boolean
  onSplitRatioChange: (ratio: number) => void
  onToggleSidebar: () => void
  onExpandSidebar: () => void
  onClose: () => void
  onRetry: () => void
  onSeek: (time: number) => void
  onSeekToCue: (cue: SubtitleCue) => void
  onTogglePlay: () => void
  onPause: () => void
  onToggleMute: () => void
  onPrevCue: () => void
  onNextCue: () => void
  onToggleLoop: () => void
  onToggleLoopCue?: (cue: SubtitleCue) => void
  onCycleRate: () => void
  onStartHoldSpeed: () => void
  onEndHoldSpeed: () => void
  onChangeMode: (mode: SubtitleDisplayMode) => void
  onCycleMode: () => void
  onTogglePeekCue: (cueId: string) => void
  onSelectTrack: (track: CaptionTrack) => void
  onSelectQuality: (quality: string) => void
  onChangeTranslationSource: (source: TranslationSource) => void
  onToggleAutoFollow: () => void
  onChangeTheme: (theme: ThemeId) => void
  onRetryTranslate: () => void
  onOpenSettings: () => void
  onWebControllerReady?: (controller: WebYouTubeController | null) => void
  onWebPlaybackChange?: (snapshot: WebPlaybackSnapshot) => void
  onWebError?: (message: string) => void
}

/**
 * 学习主视图容器
 * NOTE: 全程只挂载单一稳定的 <VideoStageSlot> 实例，通过 CSS 切换在
 * 横屏分栏 / 竖屏上下分栏 / Edge-to-Edge 全屏悬浮字幕 之间 0ms 无缝过渡，
 * 切换全屏时绝不销毁重建 YouTube 播放器，播放进度与字幕完全不断流。
 */
export function StudyView({
  videoId,
  title,
  cues,
  tracks,
  selectedTrackLang,
  activeIndex,
  activeCue,
  currentTime,
  duration,
  isPlaying,
  isMuted,
  isLooping,
  loopedCueId = null,
  playbackRate,
  isHoldSpeedBoosted,
  loadError,
  preferredQuality,
  currentQuality,
  currentQualityLabel,
  availableQualities,
  displayMode,
  peekedCueIds,
  translationSource,
  hasOfficialTranslations,
  isTranslating,
  translationError,
  autoFollowScroll,
  theme,
  apiConfig,
  targetLanguage,
  isPortrait,
  isFullscreenCinema,
  isSidebarCollapsed,
  splitRatio,
  isSettingsOpen: _isSettingsOpen,
  onSplitRatioChange,
  onToggleSidebar,
  onExpandSidebar,
  onClose,
  onRetry,
  onSeek,
  onSeekToCue,
  onTogglePlay,
  onPause,
  onToggleMute,
  onPrevCue,
  onNextCue,
  onToggleLoop,
  onToggleLoopCue,
  onCycleRate,
  onStartHoldSpeed,
  onEndHoldSpeed,
  onChangeMode,
  onCycleMode,
  onTogglePeekCue,
  onSelectTrack,
  onSelectQuality,
  onChangeTranslationSource,
  onToggleAutoFollow,
  onChangeTheme,
  onRetryTranslate,
  onOpenSettings,
  onWebControllerReady,
  onWebPlaybackChange,
  onWebError,
}: StudyViewProps) {
  const isNative = Capacitor.isNativePlatform()
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false)
  const [moreMenuInitialPanel, setMoreMenuInitialPanel] = useState<'root' | 'quality'>('root')
  const [isQualityAdjustMode, setIsQualityAdjustMode] = useState(false)

  const handleOpenQualityControl = useCallback(() => {
    if (isNative) {
      setMoreMenuInitialPanel('quality')
      setIsMoreMenuOpen(true)
    } else {
      setIsQualityAdjustMode(true)
    }
  }, [isNative])

  const handleToggleMoreMenu = useCallback(() => {
    setMoreMenuInitialPanel('root')
    setIsMoreMenuOpen((prev) => !prev)
  }, [])
  const [activeLookup, setActiveLookup] = useState<
    | ({ kind: 'word' } & WordLongPressPayload)
    | ({ kind: 'phrase' } & PhraseClickPayload)
    | null
  >(null)
  const wasPlayingBeforeLookupRef = useRef(false)
  const splitContainerRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)

  const prevFullscreenRef = useRef(isFullscreenCinema)
  // 仅在全屏/非全屏模式切换时复位 Web 画质调节穿透模式，避免误关非全屏态刚开启的画质穿透
  useEffect(() => {
    if (prevFullscreenRef.current !== isFullscreenCinema) {
      prevFullscreenRef.current = isFullscreenCinema
      setIsQualityAdjustMode(false)
    }
  }, [isFullscreenCinema])

  // 非全屏模式下开启画质调节穿透时，也支持按 Esc 快速退出恢复长按倍速手势
  useEffect(() => {
    if (isFullscreenCinema || !isQualityAdjustMode || isMoreMenuOpen || activeLookup) return
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsQualityAdjustMode(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeLookup, isFullscreenCinema, isMoreMenuOpen, isQualityAdjustMode])

  // 学习页视频始终置于 back 层，使小窗悬浮字幕、右下角自定义全屏按钮、查词浮卡与菜单均清晰叠加在视频上方
  const stageLayer = 'back'

  const pauseForLookup = useCallback(() => {
    if (isPlaying) {
      wasPlayingBeforeLookupRef.current = true
      onPause()
    } else {
      wasPlayingBeforeLookupRef.current = false
    }
  }, [isPlaying, onPause])

  const handleWordLongPress = useCallback(
    (payload: WordLongPressPayload) => {
      pauseForLookup()
      setActiveLookup({ kind: 'word', ...payload })
    },
    [pauseForLookup],
  )

  const handlePhraseClick = useCallback(
    (payload: PhraseClickPayload) => {
      pauseForLookup()
      setActiveLookup({ kind: 'phrase', ...payload })
    },
    [pauseForLookup],
  )

  const handleCloseWordLookup = useCallback(() => {
    setActiveLookup(null)
    if (wasPlayingBeforeLookupRef.current) {
      wasPlayingBeforeLookupRef.current = false
      onTogglePlay()
    }
  }, [onTogglePlay])

  const handleDividerPointerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
  }, [])

  const handleDividerPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current || !splitContainerRef.current) return
      const rect = splitContainerRef.current.getBoundingClientRect()
      if (rect.width <= 0) return
      onSplitRatioChange((event.clientX - rect.left) / rect.width)
    },
    [onSplitRatioChange],
  )

  const handleDividerPointerUp = useCallback(() => {
    draggingRef.current = false
  }, [])

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: isNative ? 'transparent' : 'var(--bg-canvas)',
        position: 'relative',
      }}
    >
      {/* 非全屏顶栏（全屏时隐藏，改由 FullscreenStudyOverlay 悬浮 OSD 接管） */}
      {!isFullscreenCinema ? (
        <StudyTopBar
          title={title}
          isSidebarCollapsed={isSidebarCollapsed}
          isPortrait={isPortrait}
          isMoreMenuOpen={isMoreMenuOpen}
          onClose={onClose}
          onToggleSidebar={onToggleSidebar}
          onToggleMoreMenu={handleToggleMoreMenu}
        />
      ) : null}

      {/* 单一稳定布局容器：横屏 / 竖屏 / 真全屏共享同一棵 VideoStageSlot 子树 */}
      <div
        ref={splitContainerRef}
        style={
          isFullscreenCinema
            ? {
                position: 'fixed',
                inset: 0,
                display: 'block',
                zIndex: 10,
              }
            : isPortrait
              ? {
                  flex: 1,
                  minHeight: 0,
                  paddingLeft: 'calc(14px + var(--safe-left))',
                  paddingRight: 'calc(14px + var(--safe-right))',
                  paddingBottom: 'calc(14px + var(--safe-bottom))',
                  paddingTop: '6px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }
              : {
                  flex: 1,
                  minHeight: 0,
                  paddingLeft: 'calc(16px + var(--safe-left))',
                  paddingRight: 'calc(16px + var(--safe-right))',
                  paddingBottom: 'calc(16px + var(--safe-bottom))',
                  paddingTop: '4px',
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'stretch',
                }
        }
      >
        {/* 视频 + 进度条 + 控制坞区域 */}
        <div
          style={
            isFullscreenCinema
              ? {
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                }
              : isPortrait
                ? {
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    flexShrink: 0,
                  }
                : {
                    width: `${(splitRatio * 100).toFixed(2)}%`,
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }
          }
        >
          {/* 唯一 VideoStageSlot 实例（绝不卸载重建） */}
          <div
            style={
              isFullscreenCinema
                ? {
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                  }
                : isPortrait
                  ? {
                      width: '100%',
                      aspectRatio: '16 / 9',
                      flexShrink: 0,
                    }
                  : {
                      flex: 1,
                      minHeight: 0,
                      display: 'flex',
                      alignItems: 'center',
                    }
            }
          >
            <div
              style={
                isFullscreenCinema || isPortrait
                  ? { width: '100%', height: '100%' }
                  : { width: '100%', maxHeight: '100%', aspectRatio: '16 / 9' }
              }
            >
              <VideoStageSlot
                videoId={videoId}
                videoTitle={title}
                isPlaying={isPlaying}
                isMuted={isMuted}
                isHoldSpeedBoosted={isHoldSpeedBoosted}
                isFullscreen={isFullscreenCinema}
                isQualityAdjustMode={isQualityAdjustMode}
                cornerRadius={isFullscreenCinema ? 0 : isPortrait ? 16 : 18}
                loadError={loadError}
                layer={stageLayer}
                activeCue={activeCue}
                displayMode={displayMode}
                peekedCueIds={peekedCueIds}
                onTogglePeekCue={onTogglePeekCue}
                onTogglePlay={onTogglePlay}
                onToggleMute={onToggleMute}
                onStartHoldSpeed={onStartHoldSpeed}
                onEndHoldSpeed={onEndHoldSpeed}
                onToggleQualityAdjust={() => {
                  if (isQualityAdjustMode) setIsQualityAdjustMode(false)
                  else handleOpenQualityControl()
                }}
                onEnterFullscreen={onToggleSidebar}
                onRetry={onRetry}
                onWebControllerReady={onWebControllerReady}
                onWebPlaybackChange={onWebPlaybackChange}
                onWebError={onWebError}
              />
            </div>
          </div>

          {!isFullscreenCinema ? (
            <>
              <ProgressScrubber currentTime={currentTime} duration={duration} onSeek={onSeek} />
              <ListeningControlDock
                compact={isPortrait}
                isPlaying={isPlaying}
                isLooping={isLooping}
                playbackRate={playbackRate}
                isHoldSpeedBoosted={isHoldSpeedBoosted}
                displayMode={displayMode}
                onTogglePlay={onTogglePlay}
                onPrevCue={onPrevCue}
                onNextCue={onNextCue}
                onToggleLoop={onToggleLoop}
                onCycleRate={onCycleRate}
                onChangeMode={onChangeMode}
                onCycleMode={onCycleMode}
              />
            </>
          ) : null}
        </div>

        {/* 横屏中间拖拽抓手 */}
        {!isFullscreenCinema && !isPortrait ? (
          <div
            onPointerDown={handleDividerPointerDown}
            onPointerMove={handleDividerPointerMove}
            onPointerUp={handleDividerPointerUp}
            onPointerCancel={handleDividerPointerUp}
            title="左右拖动调节分栏比例"
            style={{
              width: '18px',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'col-resize',
              touchAction: 'none',
            }}
          >
            <div
              style={{
                width: '4px',
                height: '52px',
                borderRadius: '99px',
                backgroundColor: 'var(--bg-handle)',
              }}
            />
          </div>
        ) : null}

        {/* 右侧 / 竖屏下方无边框通透台词本 */}
        {!isFullscreenCinema ? (
          <div style={{ flex: 1, minWidth: 0, minHeight: 0 }}>
            <TranscriptPanel
              cues={cues}
              activeIndex={activeIndex}
              displayMode={displayMode}
              peekedCueIds={peekedCueIds}
              selectedLookupWord={
                activeLookup?.kind === 'word'
                  ? { cueId: activeLookup.cue.id, word: activeLookup.word }
                  : null
              }
              selectedLookupPhrase={
                activeLookup?.kind === 'phrase'
                  ? { cueId: activeLookup.cue.id, phraseId: activeLookup.entry.id }
                  : null
              }
              isLooping={isLooping}
              loopedCueId={loopedCueId}
              isTranslating={isTranslating}
              translationError={translationError}
              autoFollowScroll={autoFollowScroll}
              onSeekToCue={onSeekToCue}
              onTogglePeekCue={onTogglePeekCue}
              onWordLongPress={handleWordLongPress}
              onPhraseClick={handlePhraseClick}
              onToggleLoop={onToggleLoop}
              onToggleLoopCue={onToggleLoopCue}
              onRestoreBilingual={() => onChangeMode('bilingual')}
              onRetryTranslate={onRetryTranslate}
            />
          </div>
        ) : null}
      </div>

      {/* 全屏悬浮字幕与自动淡出 OSD 叠加层 */}
      {isFullscreenCinema ? (
        <FullscreenStudyOverlay
          title={title}
          activeCue={activeCue}
          displayMode={displayMode}
          peekedCueIds={peekedCueIds}
          currentTime={currentTime}
          duration={duration}
          isPlaying={isPlaying}
          isLooping={isLooping}
          playbackRate={playbackRate}
          isHoldSpeedBoosted={isHoldSpeedBoosted}
          isMoreMenuOpen={isMoreMenuOpen}
          isQualityAdjustMode={isQualityAdjustMode}
          onExitQualityAdjustMode={() => setIsQualityAdjustMode(false)}
          onOpenQuality={handleOpenQualityControl}
          onStartHoldSpeed={onStartHoldSpeed}
          onEndHoldSpeed={onEndHoldSpeed}
          onExpandSidebar={onExpandSidebar}
          onToggleMoreMenu={handleToggleMoreMenu}
          onSeek={onSeek}
          onTogglePlay={onTogglePlay}
          onPrevCue={onPrevCue}
          onNextCue={onNextCue}
          onToggleLoop={onToggleLoop}
          onCycleRate={onCycleRate}
          onChangeMode={onChangeMode}
          onCycleMode={onCycleMode}
          onTogglePeekCue={onTogglePeekCue}
        />
      ) : null}

      {isMoreMenuOpen ? (
        <MoreMenuPopover
          key={moreMenuInitialPanel}
          tracks={tracks}
          selectedTrackLang={selectedTrackLang}
          translationSource={translationSource}
          hasOfficialTranslations={hasOfficialTranslations}
          autoFollowScroll={autoFollowScroll}
          theme={theme}
          isNative={isNative}
          isFullscreenCinema={isFullscreenCinema}
          preferredQuality={preferredQuality}
          currentQuality={currentQuality}
          currentQualityLabel={currentQualityLabel}
          availableQualities={availableQualities}
          initialSubPanel={moreMenuInitialPanel}
          onSelectTrack={onSelectTrack}
          onSelectQuality={onSelectQuality}
          onEnterWebQualityAdjust={() => setIsQualityAdjustMode(true)}
          onChangeTranslationSource={onChangeTranslationSource}
          onToggleAutoFollow={onToggleAutoFollow}
          onChangeTheme={onChangeTheme}
          onOpenSettings={onOpenSettings}
          onClose={() => setIsMoreMenuOpen(false)}
        />
      ) : null}

      {activeLookup ? (
        <WordLookupPopover
          word={activeLookup.kind === 'word' ? activeLookup.word : activeLookup.entry.canonical}
          sentence={activeLookup.cue.text}
          anchorRect={activeLookup.anchorRect}
          apiConfig={apiConfig}
          targetLanguage={targetLanguage}
          phraseEntry={activeLookup.kind === 'phrase' ? activeLookup.entry : undefined}
          onOpenSettings={() => {
            wasPlayingBeforeLookupRef.current = false
            setActiveLookup(null)
            onOpenSettings()
          }}
          onClose={handleCloseWordLookup}
        />
      ) : null}
    </div>
  )
}
