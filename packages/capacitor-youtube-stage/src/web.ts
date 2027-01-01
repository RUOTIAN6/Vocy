import { WebPlugin } from '@capacitor/core'
import type {
  StageFrameOptions,
  StageMountOptions,
  YouTubeStagePlugin,
} from './definitions'

const WEB_SECRET_PREFIX = 'ytlearn_session_secret:'

/**
 * Web 预览环境回退实现
 * NOTE: 在 Windows 桌面浏览器中运行 `npm.cmd run dev` 时，播放与演示台词由前端 Hooks 接管，
 * 此处主要保证插件接口完整可用，并将密钥隔离在 sessionStorage 中（关闭标签页自动销毁）。
 */
export class YouTubeStageWeb extends WebPlugin implements YouTubeStagePlugin {
  async mount(_options?: StageMountOptions): Promise<void> {
    // Web 预览模式无需挂载原生 WKWebView
  }

  async updateFrame(_options: StageFrameOptions): Promise<void> {
    // Web 预览模式由 React 布局直接渲染视频占位舞台
  }

  async setCleanPlayerMode(_options: { enabled: boolean }): Promise<void> {
    // Web 预览模式无原生 CSS 注入
  }

  async setPreferences(_options: { preferOfficialChinese: boolean }): Promise<void> {
    // 偏好状态在 React 层统一管理
  }

  async loadUrl(_options: { url: string }): Promise<void> {
    // Web 预览模式由前端路由状态接管
  }

  async goBack(): Promise<void> {}
  async goForward(): Promise<void> {}
  async reload(): Promise<void> {}

  async clearWebData(): Promise<void> {
    if (typeof sessionStorage !== 'undefined') {
      const keysToRemove: string[] = []
      for (let i = 0; i < sessionStorage.length; i += 1) {
        const key = sessionStorage.key(i)
        if (key && key.startsWith(WEB_SECRET_PREFIX)) {
          keysToRemove.push(key)
        }
      }
      keysToRemove.forEach((key) => sessionStorage.removeItem(key))
    }
  }

  async play(): Promise<void> {}
  async pause(): Promise<void> {}
  async togglePlay(): Promise<void> {}
  async toggleMute(): Promise<void> {}
  async stopPlayback(): Promise<void> {}
  async setCanvasColor(_options: { hex: string }): Promise<void> {}
  async seekTo(_options: { time: number }): Promise<void> {}
  async setPlaybackRate(_options: { rate: number }): Promise<void> {}
  async setPlaybackQuality(_options: { quality: string }): Promise<void> {}
  async selectCaptionTrack(_options: { languageCode: string; baseUrl: string }): Promise<void> {}
  async checkAuthStatus(): Promise<{ isSignedIn: boolean }> {
    return { isSignedIn: false }
  }

  async getSecret(options: { key: string }): Promise<{ value: string | null }> {
    if (typeof sessionStorage === 'undefined') {
      return { value: null }
    }
    return { value: sessionStorage.getItem(`${WEB_SECRET_PREFIX}${options.key}`) }
  }

  async setSecret(options: { key: string; value: string }): Promise<void> {
    if (typeof sessionStorage === 'undefined') {
      return
    }
    sessionStorage.setItem(`${WEB_SECRET_PREFIX}${options.key}`, options.value)
  }

  async deleteSecret(options: { key: string }): Promise<void> {
    if (typeof sessionStorage === 'undefined') {
      return
    }
    sessionStorage.removeItem(`${WEB_SECRET_PREFIX}${options.key}`)
  }
}
