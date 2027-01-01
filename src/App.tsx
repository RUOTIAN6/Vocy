import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import type { AppScreen, CaptionTrack, SubtitleCue } from '@/types/subtitle'
import { useAppSettings } from '@/hooks/useAppSettings'
import { useViewportLayout } from '@/hooks/useViewportLayout'
import { useYouTubePlayer } from '@/hooks/useYouTubePlayer'
import { useSubtitles } from '@/hooks/useSubtitles'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { BrowseView } from '@/components/browse/BrowseView'
import { StudyView } from '@/components/study/StudyView'
import { getNextPlaybackRate } from '@/components/study/ListeningControlDock'

// 懒加载设置弹窗，减小首屏初始化体积
const LazySettingsModal = lazy(() =>
  import('@/components/settings/SettingsModal').then((m) => ({
    default: m.SettingsModal,
  })),
)

/**
 * YouTubeLearn 应用根组件
 * 串联浏览选片、学习分栏、横屏真全屏悬浮字幕与自定义大模型 API 设置。
 */
export function App() {
  const isNative = Capacitor.isNativePlatform()
  const [screen, setScreen] = useState<AppScreen>('browse')
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  // NOTE: 将字幕列表同步为独立状态传入播放器 Hook，确保循环逻辑与 subtitles 更新零帧延迟对齐
  const [syncedCues, setSyncedCues] = useState<SubtitleCue[]>([])

  const {
    apiConfig,
    preferences,
    cacheSizeText,
    updateApiConfig,
    updatePreferences,
    refreshCacheSize,
    clearAllTranslationCache,
  } = useAppSettings()

  const {
    isPortrait,
    isFullscreenCinema,
    isSidebarCollapsed,
    splitRatio,
    setSplitRatio,
    toggleSidebar,
    expandSidebar,
  } = useViewportLayout()

  // NOTE: player 与 subtitles 存在双向事件关联，使用 ref 解耦回调，避免 Hook 循环依赖
  const subtitlesBridgeRef = useRef<{
    applyTracks: (videoId: string, tracks: CaptionTrack[]) => void
    applySubtitles: (
      videoId: string,
      languageCode: string,
      cues: Array<{ id: string; startTime: number; endTime: number; text: string }>,
    ) => void
    applyOfficialTranslations: (
      videoId: string,
      languageCode: string,
      translations: Record<string, string>,
    ) => void
    activeCue: SubtitleCue | null
  }>({
    applyTracks: () => {},
    applySubtitles: () => {},
    applyOfficialTranslations: () => {},
    activeCue: null,
  })

  const player = useYouTubePlayer({
    autoEnterStudy: preferences.autoEnterStudy,
    preferOfficialChinese: preferences.preferOfficialChinese,
    loopTailBufferMs: preferences.loopTailBufferMs,
    cues: syncedCues,
    activeCue: subtitlesBridgeRef.current.activeCue,
    onRouteEnterVideo: () => {
      setScreen('study')
    },
    onTracksReceived: (vid, tracks) => {
      subtitlesBridgeRef.current.applyTracks(vid, tracks)
    },
    onSubtitlesReceived: (vid, lang, cues) => {
      subtitlesBridgeRef.current.applySubtitles(vid, lang, cues)
    },
    onOfficialTranslationReceived: (vid, lang, map) => {
      subtitlesBridgeRef.current.applyOfficialTranslations(vid, lang, map)
    },
  })

  const subtitles = useSubtitles({
    videoId: player.videoId,
    currentTime: player.currentTime,
    apiConfig,
    targetLanguage: preferences.targetLanguage,
    preferOfficialChinese: preferences.preferOfficialChinese,
    onCacheUpdated: refreshCacheSize,
  })

  subtitlesBridgeRef.current = {
    applyTracks: subtitles.applyTracks,
    applySubtitles: subtitles.applySubtitles,
    applyOfficialTranslations: subtitles.applyOfficialTranslations,
    activeCue: subtitles.activeCue,
  }

  useEffect(() => {
    setSyncedCues(subtitles.cues)
  }, [subtitles.cues])

  // 单行循环期间锁定高亮行，避免临界帧闪烁到下一行
  const effectiveActiveIndex =
    player.isLooping && player.loopedCueIndex >= 0
      ? player.loopedCueIndex
      : subtitles.activeIndex
  const effectiveActiveCue =
    effectiveActiveIndex >= 0 ? (subtitles.cues[effectiveActiveIndex] ?? null) : null

  const handleSeek = useCallback(
    (time: number) => {
      player.lockLoopAtTime(time)
      player.seekTo(time)
    },
    [player],
  )

  const handleSeekToCue = useCallback(
    (cue: SubtitleCue) => {
      player.lockLoopToCue(cue)
      player.seekTo(cue.startTime, { autoPlay: true })
    },
    [player],
  )

  const handlePrevCue = useCallback(() => {
    if (subtitles.cues.length === 0) return
    const targetIdx = Math.max(0, effectiveActiveIndex - 1)
    const targetCue = subtitles.cues[targetIdx]
    player.lockLoopToCue(targetCue)
    player.seekTo(targetCue.startTime)
  }, [effectiveActiveIndex, player, subtitles.cues])

  const handleNextCue = useCallback(() => {
    if (subtitles.cues.length === 0) return
    const targetIdx = Math.min(subtitles.cues.length - 1, effectiveActiveIndex + 1)
    const targetCue = subtitles.cues[targetIdx]
    player.lockLoopToCue(targetCue)
    player.seekTo(targetCue.startTime)
  }, [effectiveActiveIndex, player, subtitles.cues])

  const handleSelectTrack = useCallback(
    (track: CaptionTrack) => {
      player.resetLoop()
      subtitles.selectTrack(track)
    },
    [player, subtitles],
  )

  const handleCycleRate = useCallback(() => {
    player.setPlaybackRate(getNextPlaybackRate(player.playbackRate))
  }, [player])

  const handleCloseStudy = useCallback(() => {
    expandSidebar()
    player.exitStudyVideo()
    setScreen('browse')
  }, [expandSidebar, player])

  const handleOpenSettings = useCallback(() => {
    refreshCacheSize()
    setIsSettingsOpen(true)
  }, [refreshCacheSize])

  useKeyboardShortcuts({
    enabled: screen === 'study' && !isSettingsOpen,
    onTogglePlay: player.togglePlay,
    onPrevCue: handlePrevCue,
    onNextCue: handleNextCue,
    onToggleLoop: player.toggleLoop,
    onCycleDisplayMode: subtitles.cycleDisplayMode,
    onToggleFullscreen: toggleSidebar,
  })

  return (
    <div className={`app-root ${isNative ? 'is-native-transparent' : ''}`}>
      {screen === 'browse' ? (
        <BrowseView
          currentUrl={player.currentUrl}
          isSignedIn={player.isSignedIn}
          canGoBack={player.canGoBack}
          canGoForward={player.canGoForward}
          isRefreshing={player.isRefreshing}
          loadError={player.loadError}
          isSettingsOpen={isSettingsOpen}
          hasActiveVideo={Boolean(player.videoId)}
          theme={preferences.theme}
          searchQuery={player.searchQuery}
          searchResults={player.searchResults}
          feedVideos={player.feedVideos}
          activeCategory={player.activeCategory}
          watchHistory={player.watchHistory}
          isSearching={player.isSearching}
          toastMessage={player.toastMessage}
          onSearchQueryChange={player.setSearchQuery}
          onCategoryChange={player.changeCategory}
          onBack={player.goBack}
          onForward={player.goForward}
          onReload={player.reload}
          onSubmitInput={player.navigateByInput}
          onChangeTheme={(theme) => updatePreferences({ theme })}
          onOpenYouTubeLogin={player.openYouTubeLogin}
          onStopNativeWebView={player.hideNativeWebView}
          onRefreshAuthStatus={player.refreshAuthStatus}
          onOpenSettings={handleOpenSettings}
          onOpenDemoVideo={player.openDemoVideo}
          onResumeStudy={() => setScreen('study')}
        />
      ) : (
        <StudyView
          videoId={player.videoId}
          title={player.videoTitle}
          cues={subtitles.cues}
          tracks={subtitles.tracks}
          selectedTrackLang={subtitles.selectedTrackLang}
          activeIndex={effectiveActiveIndex}
          activeCue={effectiveActiveCue}
          currentTime={player.currentTime}
          duration={player.duration}
          isPlaying={player.isPlaying}
          isMuted={player.isMuted}
          isLooping={player.isLooping}
          loopedCueId={player.loopedCueId}
          playbackRate={player.playbackRate}
          isHoldSpeedBoosted={player.isHoldSpeedBoosted}
          loadError={player.loadError}
          preferredQuality={player.preferredQuality}
          currentQuality={player.currentQuality}
          currentQualityLabel={player.currentQualityLabel}
          availableQualities={player.availableQualities}
          displayMode={subtitles.displayMode}
          peekedCueIds={subtitles.peekedCueIds}
          translationSource={subtitles.translationSource}
          hasOfficialTranslations={subtitles.hasOfficialTranslations}
          isTranslating={subtitles.isTranslating}
          translationError={subtitles.translationError}
          autoFollowScroll={preferences.autoFollowScroll}
          theme={preferences.theme}
          apiConfig={apiConfig}
          targetLanguage={preferences.targetLanguage}
          isPortrait={isPortrait}
          isFullscreenCinema={isFullscreenCinema}
          isSidebarCollapsed={isSidebarCollapsed}
          splitRatio={splitRatio}
          isSettingsOpen={isSettingsOpen}
          onSplitRatioChange={setSplitRatio}
          onToggleSidebar={toggleSidebar}
          onExpandSidebar={expandSidebar}
          onClose={handleCloseStudy}
          onRetry={player.reloadCurrentStudyVideo}
          onSeek={handleSeek}
          onSeekToCue={handleSeekToCue}
          onTogglePlay={player.togglePlay}
          onPause={player.pause}
          onToggleMute={player.toggleMute}
          onPrevCue={handlePrevCue}
          onNextCue={handleNextCue}
          onToggleLoop={player.toggleLoop}
          onToggleLoopCue={player.toggleLoopForCue}
          onCycleRate={handleCycleRate}
          onStartHoldSpeed={player.startHoldSpeedBoost}
          onEndHoldSpeed={player.endHoldSpeedBoost}
          onChangeMode={subtitles.changeDisplayMode}
          onCycleMode={subtitles.cycleDisplayMode}
          onTogglePeekCue={subtitles.togglePeekCue}
          onSelectTrack={handleSelectTrack}
          onSelectQuality={player.setPlaybackQuality}
          onChangeTranslationSource={subtitles.setTranslationSource}
          onToggleAutoFollow={() =>
            updatePreferences({ autoFollowScroll: !preferences.autoFollowScroll })
          }
          onChangeTheme={(theme) => updatePreferences({ theme })}
          onRetryTranslate={() => {
            void subtitles.triggerAiTranslation(true)
          }}
          onOpenSettings={handleOpenSettings}
          onWebControllerReady={player.handleWebControllerReady}
          onWebPlaybackChange={player.handleWebPlaybackChange}
          onWebError={player.handleWebPlayerError}
        />
      )}

      {isSettingsOpen ? (
        <Suspense fallback={null}>
          <LazySettingsModal
            apiConfig={apiConfig}
            preferences={preferences}
            cacheSizeText={cacheSizeText}
            onSaveApiConfig={updateApiConfig}
            onUpdatePreferences={updatePreferences}
            onClearCache={clearAllTranslationCache}
            onClearWebData={player.clearWebData}
            onClose={() => setIsSettingsOpen(false)}
          />
        </Suspense>
      ) : null}
    </div>
  )
}
