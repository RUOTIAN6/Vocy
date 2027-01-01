import type { CapacitorConfig } from '@capacitor/cli'

// NOTE: 将 iOS WebView 背景设为透明，便于原生 YouTube WKWebView 在底层（layer: 'back'）
// 渲染时直接透出视频画面，从而实现全屏悬浮双语字幕和无遮挡毛玻璃弹窗。
const config: CapacitorConfig = {
  appId: 'com.youtubelearn.app',
  appName: 'YouTubeLearn',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  ios: {
    backgroundColor: '#00000000',
    allowsLinkPreview: false,
    contentInset: 'never',
    scrollEnabled: false,
  },
}

export default config
