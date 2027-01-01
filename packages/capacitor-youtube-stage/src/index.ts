import { registerPlugin } from '@capacitor/core'
import type { YouTubeStagePlugin } from './definitions'

/**
 * YouTubeStage 原生混合插件单例
 * - 在 iPadOS（Capacitor 原生壳）中调用 Swift 实现的持久化 WKWebView 与 Keychain
 * - 在 Windows 浏览器预览环境中自动回退到内置演示实现
 */
const YouTubeStage = registerPlugin<YouTubeStagePlugin>('YouTubeStage', {
  web: () => import('./web').then((m) => new m.YouTubeStageWeb()),
})

export * from './definitions'
export { YouTubeStage }
