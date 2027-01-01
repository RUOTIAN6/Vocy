import { useEffect, useMemo, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { YouTubeStage } from 'capacitor-youtube-stage'
import {
  Clock,
  ExternalLink,
  History,
  Home,
  Link2,
  LogIn,
  PlaySquare,
  RefreshCw,
  User,
  X,
} from 'lucide-react'
import type { DemoVideoItem, ThemeId } from '@/types/subtitle'
import { BROWSE_CATEGORIES, DEMO_VIDEOS } from '@/data/demo-videos'
import { isYouTubeUrl } from '@/services/url-validator'
import { BrowseTopBar } from './BrowseTopBar'

interface BrowseViewProps {
  currentUrl: string
  isSignedIn: boolean
  canGoBack: boolean
  canGoForward: boolean
  isRefreshing: boolean
  loadError: string | null
  isSettingsOpen: boolean
  hasActiveVideo: boolean
  theme: ThemeId
  searchQuery: string
  searchResults: DemoVideoItem[] | null
  feedVideos: DemoVideoItem[] | null
  activeCategory: string
  watchHistory: DemoVideoItem[]
  isSearching: boolean
  toastMessage: string | null
  onSearchQueryChange: (query: string) => void
  onCategoryChange: (category: string) => void
  onBack: () => void
  onForward: () => void
  onReload: () => void
  onSubmitInput: (rawInput: string) => void
  onChangeTheme: (theme: ThemeId) => void
  onOpenYouTubeLogin: () => void
  onStopNativeWebView?: () => void
  onRefreshAuthStatus?: () => Promise<boolean>
  onOpenSettings: () => void
  onOpenDemoVideo: (video: DemoVideoItem) => void
  onResumeStudy: () => void
}

const SIDEBAR_ITEMS = [
  { id: 'home', label: '首页', icon: Home },
  { id: 'subs', label: '订阅内容', icon: PlaySquare },
  { id: 'history', label: '历史记录', icon: History },
  { id: 'later', label: '稍后观看', icon: Clock },
] as const

/**
 * YouTube 浏览与选片首页
 * - iOS 原生环境：将持久化 YouTube WKWebView 嵌入下方容器，支持完整 Google 登录态
 * - Windows 预览环境：提供真实 YouTube 推荐流刷新、站内搜索、历史记录与清晰登录引导
 */
export function BrowseView({
  currentUrl: _currentUrl,
  isSignedIn,
  canGoBack,
  canGoForward,
  isRefreshing,
  loadError: _loadError,
  isSettingsOpen,
  hasActiveVideo: _hasActiveVideo,
  theme,
  searchQuery,
  searchResults,
  feedVideos,
  activeCategory,
  watchHistory,
  isSearching,
  toastMessage,
  onSearchQueryChange,
  onCategoryChange,
  onBack,
  onForward,
  onReload,
  onSubmitInput,
  onChangeTheme,
  onOpenYouTubeLogin,
  onStopNativeWebView,
  onRefreshAuthStatus,
  onOpenSettings,
  onOpenDemoVideo,
  onResumeStudy: _onResumeStudy,
}: BrowseViewProps) {
  const isNative = Capacitor.isNativePlatform()
  const nativeLoginSlotRef = useRef<HTMLDivElement | null>(null)
  const lastPromptedUrlRef = useRef<string>('')
  const [activeNav, setActiveNav] = useState<(typeof SIDEBAR_ITEMS)[number]['id']>('home')
  const [detectedClipboardUrl, setDetectedClipboardUrl] = useState<string | null>(null)
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false)
  const [isNativeLoginOpen, setIsNativeLoginOpen] = useState(false)

  const displayedVideos = useMemo(() => {
    if (activeNav === 'history') {
      return watchHistory
    }
    if (activeNav === 'subs' || activeNav === 'later') {
      return []
    }
    if (searchResults !== null) {
      return searchResults
    }
    if (feedVideos !== null) {
      return feedVideos
    }
    const byCategory =
      activeCategory === '全部'
        ? DEMO_VIDEOS
        : DEMO_VIDEOS.filter((v) => v.category === activeCategory)
    const keyword = searchQuery.trim().toLowerCase()
    if (!keyword) return byCategory
    return byCategory.filter(
      (v) =>
        v.title.toLowerCase().includes(keyword) ||
        v.channelName.toLowerCase().includes(keyword) ||
        v.category.toLowerCase().includes(keyword),
    )
  }, [activeCategory, activeNav, feedVideos, searchQuery, searchResults, watchHistory])

  // 切回前台时静默探测剪贴板中是否有新复制的 YouTube 站内链接
  useEffect(() => {
    const checkClipboard = async (): Promise<void> => {
      if (isSettingsOpen || document.visibilityState === 'hidden') return
      if (!navigator.clipboard?.readText) return
      try {
        const text = (await navigator.clipboard.readText()).trim()
        if (text && isYouTubeUrl(text) && text !== lastPromptedUrlRef.current) {
          lastPromptedUrlRef.current = text
          setDetectedClipboardUrl(text)
        }
      } catch {
        // 无剪贴板权限或浏览器拒绝时静默跳过
      }
    }

    const handleVisibility = (): void => {
      if (document.visibilityState === 'visible') {
        void checkClipboard()
      }
    }

    window.addEventListener('focus', checkClipboard)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('focus', checkClipboard)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [isSettingsOpen])

  // 浏览主页始终隐藏原生 YouTube 网页；仅当用户主动打开原生登录弹窗时置顶展示登录页
  useEffect(() => {
    if (!isNative) return
    void YouTubeStage.setCleanPlayerMode({ enabled: false })

    if (!isNativeLoginOpen) {
      void YouTubeStage.updateFrame({
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        cornerRadius: 0,
        visible: false,
        layer: 'back',
      })
      return
    }

    const el = nativeLoginSlotRef.current
    if (!el) return
    const syncLoginFrame = (): void => {
      const rect = el.getBoundingClientRect()
      void YouTubeStage.updateFrame({
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
        cornerRadius: 0,
        visible: true,
        layer: isSettingsOpen ? 'back' : 'front',
      })
    }

    syncLoginFrame()
    const rafId = window.requestAnimationFrame(syncLoginFrame)
    const observer = new ResizeObserver(syncLoginFrame)
    observer.observe(el)
    window.addEventListener('resize', syncLoginFrame)
    return () => {
      window.cancelAnimationFrame(rafId)
      observer.disconnect()
      window.removeEventListener('resize', syncLoginFrame)
    }
  }, [isNative, isNativeLoginOpen, isSettingsOpen])

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: isNative && isNativeLoginOpen ? 'transparent' : 'var(--bg-canvas)',
        position: 'relative',
      }}
    >
      <BrowseTopBar
        isSignedIn={isSignedIn}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        isRefreshing={isRefreshing}
        theme={theme}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
        onBack={onBack}
        onForward={onForward}
        onReload={onReload}
        onSubmitInput={onSubmitInput}
        onChangeTheme={onChangeTheme}
        onOpenAccountMenu={() => setIsAccountMenuOpen((prev) => !prev)}
        onOpenSettings={onOpenSettings}
      />

      {/* YouTube 账号与登录浮层 */}
      {isAccountMenuOpen ? (
        <div
          onClick={() => setIsAccountMenuOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 70 }}
        >
          <div
            role="dialog"
            aria-label="YouTube 账号登录"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: 'calc(66px + var(--safe-top))',
              right: 'calc(16px + var(--safe-right))',
              width: 'min(90vw, 336px)',
              borderRadius: '18px',
              backgroundColor: 'var(--bg-popover)',
              border: '1px solid var(--border-popover)',
              backdropFilter: 'blur(20px)',
              boxShadow: 'var(--bg-popover-shadow)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--bg-avatar)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <User size={18} color={isSignedIn ? 'var(--accent-bright)' : 'var(--text-secondary)'} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {isSignedIn ? '已登录 YouTube 账号' : '未登录 YouTube 账号'}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {isNative
                    ? '在内置网页中登录可同步订阅与观看历史'
                    : '桌面预览受 Google 安全限制，无法内嵌登录页'}
                </div>
              </div>
            </div>

            {!isNative ? (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '12px',
                  backgroundColor: 'var(--bg-input)',
                  border: '1px solid var(--border-hairline)',
                  fontSize: '12px',
                  lineHeight: 1.55,
                  color: 'var(--text-secondary)',
                }}
              >
                点击下方按钮可在同一浏览器新标签页登录 Google/YouTube（登录后可共享播放权益），打包到 iPad 原生壳后可在 App 内直接完整登录。
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => {
                setIsAccountMenuOpen(false)
                if (isNative) {
                  setIsNativeLoginOpen(true)
                }
                onOpenYouTubeLogin()
              }}
              style={{
                height: '40px',
                borderRadius: '12px',
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-on-solid)',
                fontSize: '13.5px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
              }}
            >
              {isNative ? <LogIn size={15} /> : <ExternalLink size={15} />}
              <span>{isNative ? '前往 YouTube 登录' : '前往 YouTube 官方登录'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsAccountMenuOpen(false)
                onOpenSettings()
              }}
              style={{
                height: '36px',
                borderRadius: '10px',
                backgroundColor: 'var(--bg-circle-btn)',
                color: 'var(--text-primary)',
                fontSize: '13px',
                fontWeight: 500,
              }}
            >
              管理账号与 API 设置
            </button>
          </div>
        </div>
      ) : null}

      {detectedClipboardUrl && !isSettingsOpen ? (
        <div
          style={{
            position: 'fixed',
            top: 'calc(68px + var(--safe-top))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 55,
            maxWidth: 'min(92vw, 560px)',
            padding: '8px 10px 8px 14px',
            borderRadius: 'var(--radius-pill)',
            backgroundColor: 'var(--bg-popover)',
            border: '1px solid var(--border-popover)',
            backdropFilter: 'blur(16px)',
            boxShadow: 'var(--bg-popover-shadow)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '13px',
          }}
        >
          <Link2 size={15} color="var(--accent-bright)" style={{ flexShrink: 0 }} />
          <span
            style={{
              color: 'var(--text-primary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            检测到已复制的 YouTube 链接
          </span>
          <button
            type="button"
            onClick={() => {
              const url = detectedClipboardUrl
              setDetectedClipboardUrl(null)
              onSubmitInput(url)
            }}
            style={{
              padding: '5px 12px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-on-solid)',
              fontSize: '12px',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            立即跳转
          </button>
          <button
            type="button"
            aria-label="忽略剪贴板链接"
            onClick={() => setDetectedClipboardUrl(null)}
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-secondary)',
              flexShrink: 0,
            }}
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      {toastMessage ? (
        <div
          style={{
            position: 'fixed',
            bottom: 'calc(24px + var(--safe-bottom))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 55,
            maxWidth: 'min(90vw, 520px)',
            padding: '10px 18px',
            borderRadius: 'var(--radius-pill)',
            backgroundColor: 'var(--bg-popover)',
            border: '1px solid var(--border-popover)',
            backdropFilter: 'blur(16px)',
            boxShadow: 'var(--bg-popover-shadow)',
            color: 'var(--text-primary)',
            fontSize: '13px',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {toastMessage}
        </div>
      ) : null}

      {isNative && isNativeLoginOpen ? (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 65,
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: 'transparent',
          }}
        >
          <div
            style={{
              height: 'calc(54px + var(--safe-top))',
              paddingTop: 'var(--safe-top)',
              paddingLeft: 'calc(16px + var(--safe-left))',
              paddingRight: 'calc(16px + var(--safe-right))',
              backgroundColor: 'var(--bg-canvas)',
              borderBottom: '1px solid var(--border-hairline)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>
              登录 YouTube 账号
            </span>
            <button
              type="button"
              onClick={() => {
                // NOTE: 必须在卸载/加载空白页前先检测 WKWebsiteDataStore 中的真实登录 Cookie
                void (async () => {
                  await onRefreshAuthStatus?.()
                  setIsNativeLoginOpen(false)
                  onStopNativeWebView?.()
                })()
              }}
              style={{
                height: '34px',
                padding: '0 16px',
                borderRadius: 'var(--radius-pill)',
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-on-solid)',
                fontSize: '13px',
                fontWeight: 600,
              }}
            >
              完成登录
            </button>
          </div>
          <div ref={nativeLoginSlotRef} style={{ flex: 1, backgroundColor: 'transparent' }} />
        </div>
      ) : (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', backgroundColor: 'var(--bg-canvas)' }}>
          {/* 左侧窄导航栏 */}
          <aside
            style={{
              width: '186px',
              padding: '16px 12px',
              borderRight: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              flexShrink: 0,
            }}
          >
            {SIDEBAR_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeNav === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveNav(id)}
                  style={{
                    height: '42px',
                    padding: '0 14px',
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    fontSize: '14px',
                    fontWeight: active ? 600 : 400,
                    backgroundColor: active ? 'var(--bg-nav-active)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    transition: 'background-color 0.14s ease',
                  }}
                >
                  <Icon size={18} color={active ? 'var(--accent-bright)' : 'currentColor'} />
                  <span>{label}</span>
                </button>
              )
            })}
            <div
              style={{
                marginTop: 'auto',
                padding: '12px',
                borderRadius: '12px',
                backgroundColor: 'var(--bg-panel)',
                border: '1px solid var(--border-hairline)',
                fontSize: '12px',
                lineHeight: 1.5,
                color: 'var(--text-dim)',
              }}
            >
              点击右上角「登录」可前往 YouTube 官方登录；点击左上角 ↻ 可换一批实时推荐视频。
            </div>
          </aside>

          {/* 右侧选片网格 */}
          <main
            className="subtle-scroll"
            style={{
              flex: 1,
              minWidth: 0,
              padding: '16px 22px 28px',
            }}
          >
            {activeNav === 'home' ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  marginBottom: '20px',
                  overflowX: 'auto',
                  paddingBottom: '4px',
                }}
              >
                {BROWSE_CATEGORIES.map((category) => {
                  const active = activeCategory === category
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => onCategoryChange(category)}
                      style={{
                        padding: '7px 16px',
                        borderRadius: 'var(--radius-pill)',
                        fontSize: '13px',
                        fontWeight: active ? 600 : 500,
                        whiteSpace: 'nowrap',
                        backgroundColor: active ? 'var(--bg-chip-active)' : 'var(--bg-input)',
                        color: active ? 'var(--text-on-chip-active)' : 'var(--text-secondary)',
                        border: active ? '1px solid transparent' : '1px solid var(--border-hairline)',
                      }}
                    >
                      {category}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div
                style={{
                  fontSize: '16px',
                  fontWeight: 600,
                  marginBottom: '18px',
                  color: 'var(--text-primary)',
                }}
              >
                {activeNav === 'history'
                  ? '本地观看历史'
                  : activeNav === 'subs'
                    ? '订阅内容'
                    : '稍后观看'}
              </div>
            )}

            {isSearching || isRefreshing ? (
              <div
                style={{
                  padding: '64px 20px',
                  textAlign: 'center',
                  color: 'var(--text-secondary)',
                  fontSize: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                <RefreshCw size={16} className="spin-icon" color="var(--accent-bright)" />
                <span>
                  {isSearching ? `正在搜索 YouTube 视频 “${searchQuery}”…` : '正在刷新实时推荐视频…'}
                </span>
              </div>
            ) : activeNav === 'subs' || activeNav === 'later' ? (
              <div
                style={{
                  padding: '64px 20px',
                  textAlign: 'center',
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div style={{ fontSize: '15px', color: 'var(--text-primary)' }}>
                  {activeNav === 'subs' ? '订阅内容' : '稍后观看'}需要登录 YouTube 账号后同步
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-dim)', maxWidth: '420px', lineHeight: 1.55 }}>
                  桌面浏览器受 Google 安全策略限制无法内嵌登录页；打包安装到 iPad 原生壳后即可直接在 App 内完整登录并同步你的订阅与片单。
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isNative) setIsNativeLoginOpen(true)
                    onOpenYouTubeLogin()
                  }}
                  style={{
                    marginTop: '4px',
                    padding: '8px 18px',
                    borderRadius: 'var(--radius-pill)',
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-on-solid)',
                    fontSize: '13px',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <ExternalLink size={14} />
                  <span>{isNative ? '前往 YouTube 登录' : '前往 YouTube 官方登录'}</span>
                </button>
              </div>
            ) : displayedVideos.length === 0 ? (
              <div
                style={{
                  padding: '64px 20px',
                  textAlign: 'center',
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div style={{ fontSize: '15px', color: 'var(--text-primary)' }}>
                  {activeNav === 'history'
                    ? '还没有观看记录'
                    : `未找到匹配 “${searchQuery}” 的本地演示视频`}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-dim)' }}>
                  {activeNav === 'history'
                    ? '回到首页点击任意视频开始精听后，会自动记录在这里。'
                    : '按回车可实时搜索 YouTube，也可直接粘贴任意 YouTube 站内链接跳转。'}
                </div>
                {activeNav === 'home' && searchQuery ? (
                  <button
                    type="button"
                    onClick={() => onSearchQueryChange('')}
                    style={{
                      marginTop: '4px',
                      padding: '7px 18px',
                      borderRadius: 'var(--radius-pill)',
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-on-solid)',
                      fontSize: '13px',
                      fontWeight: 600,
                    }}
                  >
                    清空搜索
                  </button>
                ) : null}
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                  gap: '22px',
                }}
              >
                {displayedVideos.map((video) => (
                  <button
                    key={video.videoId}
                    type="button"
                    onClick={() => onOpenDemoVideo(video)}
                    style={{
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        aspectRatio: '16 / 9',
                        borderRadius: '14px',
                        background: video.accentGradient,
                        border: '1px solid var(--border-hairline)',
                        position: 'relative',
                        overflow: 'hidden',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '18px',
                      }}
                    >
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          background: 'var(--bg-thumb-glow)',
                        }}
                      />
                      {video.thumbnailUrl ? (
                        <img
                          src={video.thumbnailUrl}
                          alt={video.title}
                          loading="lazy"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                          }}
                        />
                      ) : (
                        <span
                          style={{
                            position: 'relative',
                            fontSize: '12px',
                            fontWeight: 600,
                            letterSpacing: '0.06em',
                            color: 'var(--thumb-label)',
                            textTransform: 'uppercase',
                          }}
                        >
                          {video.category} · 点击开始精听
                        </span>
                      )}
                      {video.durationText ? (
                        <span
                          style={{
                            position: 'absolute',
                            right: '10px',
                            bottom: '10px',
                            padding: '3px 7px',
                            borderRadius: '6px',
                            backgroundColor: 'var(--bg-duration-pill)',
                            color: '#f5f5f7',
                            fontSize: '11px',
                            fontWeight: 600,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {video.durationText}
                        </span>
                      ) : null}
                    </div>

                    <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          background: 'var(--bg-avatar-grad)',
                          color: 'var(--accent-bright)',
                          fontSize: '12px',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginTop: '2px',
                        }}
                      >
                        {video.channelName.slice(0, 1)}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '14px',
                            fontWeight: 600,
                            color: 'var(--text-primary)',
                            lineHeight: 1.38,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {video.title}
                        </div>
                        <div
                          style={{
                            marginTop: '4px',
                            fontSize: '12px',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {[video.channelName, video.viewsText, video.publishedText]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  )
}
