import { useEffect, useRef } from 'react'

export interface WebYouTubeController {
  play: () => void
  pause: () => void
  togglePlay: () => void
  toggleMute: () => void
  seekTo: (time: number) => void
  setPlaybackRate: (rate: number) => void
}

export interface WebPlaybackSnapshot {
  currentTime: number
  duration: number
  isPlaying: boolean
  isMuted: boolean
  playbackRate: number
  playbackQuality?: string
  isBuffering: boolean
}

interface YouTubeIframePlayerProps {
  videoId: string
  onControllerReady?: (controller: WebYouTubeController | null) => void
  onPlaybackChange?: (snapshot: WebPlaybackSnapshot) => void
  onError?: (message: string) => void
}

interface YTPlayerInstance {
  playVideo: () => void
  pauseVideo: () => void
  mute: () => void
  unMute: () => void
  isMuted: () => boolean
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void
  setPlaybackRate: (rate: number) => void
  getCurrentTime: () => number
  getDuration: () => number
  getPlayerState: () => number
  getPlaybackRate: () => number
  getPlaybackQuality?: () => string
  getAvailableQualityLevels?: () => string[]
  getIframe?: () => HTMLIFrameElement
  destroy: () => void
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string
      width?: string | number
      height?: string | number
      playerVars?: Record<string, string | number>
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void
        onPlaybackRateChange?: (event: { data: number; target: YTPlayerInstance }) => void
        onPlaybackQualityChange?: (event: { data: string; target: YTPlayerInstance }) => void
        onError?: (event: { data: number }) => void
      }
    },
  ) => YTPlayerInstance
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

let apiLoaderPromise: Promise<YTNamespace> | null = null

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('非浏览器环境无法加载 YouTube 播放器'))
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT)
  }
  if (apiLoaderPromise) {
    return apiLoaderPromise
  }

  apiLoaderPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prevCallback = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.()
      if (window.YT?.Player) {
        resolve(window.YT)
      } else {
        reject(new Error('YouTube IFrame API 初始化失败'))
      }
    }

    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]')
    if (!existing) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.async = true
      script.onerror = () => {
        apiLoaderPromise = null
        reject(new Error('无法加载 YouTube 播放器脚本，请检查网络或代理'))
      }
      document.head.appendChild(script)
    }
  })

  return apiLoaderPromise
}

function mapPlayerErrorMessage(code: number): string {
  switch (code) {
    case 2:
      return '无效的视频 ID，请检查链接是否正确。'
    case 5:
      return 'HTML5 播放器加载异常，请点击重试。'
    case 100:
      return '该视频不存在或已被设为私享。'
    case 101:
    case 150:
      return '视频作者禁止外部嵌入播放（真机 iPad 原生壳中不受此限制，仍可正常观看）。'
    default:
      return `YouTube 播放器错误（代码 ${code}），请检查网络或重试。`
  }
}

/**
 * 桌面浏览器预览用真实 YouTube 官方 IFrame 播放器
 * NOTE: 挂载官方 iframe_api，支持真实音画播放、跳转、倍速与实时进度同步；
 * 真机 iPad 则由原生 Capacitor 插件的持久化 WKWebView 接管，支持完整登录态与禁止嵌入的视频。
 */
export function YouTubeIframePlayer({
  videoId,
  onControllerReady,
  onPlaybackChange,
  onError,
}: YouTubeIframePlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const callbacksRef = useRef({ onControllerReady, onPlaybackChange, onError })
  callbacksRef.current = { onControllerReady, onPlaybackChange, onError }

  useEffect(() => {
    let disposed = false
    let player: YTPlayerInstance | null = null
    let pollTimer: number | null = null

    const emitSnapshot = (instance: YTPlayerInstance): void => {
      try {
        const state = instance.getPlayerState()
        const currentTime = instance.getCurrentTime()
        const duration = instance.getDuration()
        const rate = instance.getPlaybackRate()
        const muted = typeof instance.isMuted === 'function' ? Boolean(instance.isMuted()) : false
        let playbackQuality: string | undefined
        try {
          playbackQuality =
            typeof instance.getPlaybackQuality === 'function'
              ? instance.getPlaybackQuality() || undefined
              : undefined
        } catch {
          playbackQuality = undefined
        }
        callbacksRef.current.onPlaybackChange?.({
          currentTime: Number.isFinite(currentTime) ? currentTime : 0,
          duration: Number.isFinite(duration) ? duration : 0,
          // YT.PlayerState.PLAYING === 1, BUFFERING === 3
          isPlaying: state === 1,
          isMuted: muted,
          playbackRate: Number.isFinite(rate) && rate > 0 ? rate : 1,
          playbackQuality,
          isBuffering: state === 3,
        })
      } catch {
        // 播放器销毁过渡期忽略读取异常
      }
    }

    const mountPlayer = async (): Promise<void> => {
      const container = hostRef.current
      if (!container) return

      try {
        const YT = await loadYouTubeIframeApi()
        if (disposed || !hostRef.current) return

        // 创建独立子节点供 YT.Player 替换为 iframe，便于卸载时安全清理
        hostRef.current.textContent = ''
        const mountNode = document.createElement('div')
        mountNode.style.width = '100%'
        mountNode.style.height = '100%'
        hostRef.current.appendChild(mountNode)

        player = new YT.Player(mountNode, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 0,
            // NOTE: 官方 IFrame API 已废弃代码侧 setPlaybackQuality，开启 controls=1 保留右下角 ⚙ 齿轮供用户真实调画质；
            // 同时严格保持 fs=0 与移除 allowfullscreen，禁止跳转 YouTube 官方全屏页
            controls: 1,
            fs: 0,
            disablekb: 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            cc_load_policy: 0,
          },
          events: {
            onReady: (ev) => {
              if (disposed) return
              const instance = ev.target
              // 彻底移除 iframe 全屏权限属性，避免双击或系统手势触发 YouTube 官方全屏页
              try {
                const iframe = instance.getIframe?.()
                iframe?.removeAttribute('allowfullscreen')
                iframe?.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture')
              } catch {
                // 忽略跨域或属性不可写异常
              }
              const controller: WebYouTubeController = {
                play: () => instance.playVideo(),
                pause: () => instance.pauseVideo(),
                togglePlay: () => {
                  const st = instance.getPlayerState()
                  // NOTE: 缓冲态（3）同样视为播放中，点击应立刻暂停避免无法停下
                  if (st === 1 || st === 3) instance.pauseVideo()
                  else instance.playVideo()
                  emitSnapshot(instance)
                },
                toggleMute: () => {
                  if (instance.isMuted()) instance.unMute()
                  else instance.mute()
                  emitSnapshot(instance)
                },
                seekTo: (time: number) => {
                  instance.seekTo(Math.max(0, time), true)
                  emitSnapshot(instance)
                },
                setPlaybackRate: (rate: number) => {
                  instance.setPlaybackRate(rate)
                  emitSnapshot(instance)
                },
              }
              callbacksRef.current.onControllerReady?.(controller)
              emitSnapshot(instance)

              pollTimer = window.setInterval(() => {
                if (!disposed) emitSnapshot(instance)
              }, 100)
            },
            onStateChange: (ev) => {
              if (!disposed) emitSnapshot(ev.target)
            },
            onPlaybackRateChange: (ev) => {
              if (!disposed) emitSnapshot(ev.target)
            },
            onPlaybackQualityChange: (ev) => {
              if (!disposed) emitSnapshot(ev.target)
            },
            onError: (ev) => {
              if (!disposed) {
                callbacksRef.current.onError?.(mapPlayerErrorMessage(ev.data))
              }
            },
          },
        })
      } catch (err) {
        if (!disposed) {
          callbacksRef.current.onError?.(
            err instanceof Error ? err.message : '无法加载 YouTube 播放器',
          )
        }
      }
    }

    void mountPlayer()

    return () => {
      disposed = true
      if (pollTimer !== null) {
        window.clearInterval(pollTimer)
      }
      callbacksRef.current.onControllerReady?.(null)
      try {
        player?.destroy()
      } catch {
        // 忽略重复销毁异常
      }
    }
  }, [videoId])

  return (
    <div
      ref={hostRef}
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: '#000000',
      }}
    />
  )
}
