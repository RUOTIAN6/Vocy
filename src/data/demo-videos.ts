import type { DemoVideoItem } from '@/types/subtitle'

/**
 * 浏览首页精选真实 YouTube 视频列表（均已确认公开且包含英文字幕）
 * NOTE: 点击任意卡片在本地预览模式下直接挂载官方 YouTube IFrame 播放器并实时抓取真实字幕；
 * 若当前网络暂时无法连通 YouTube 字幕接口，则回退展示占位提示。
 */
export const DEMO_VIDEOS: DemoVideoItem[] = [
  {
    videoId: 'Jbdiu4ZPjrE',
    title: 'We Scammed A Scammer on Dating Apps Then Confronted Him IRL | Super Scam Me w/ Mariana van Zeller',
    channelName: 'National Geographic',
    viewsText: '179K views',
    publishedText: 'Documentary',
    durationText: '1:03:43',
    durationSeconds: 3822,
    category: '纪录片',
    accentGradient: 'linear-gradient(135deg, #2b1f3b 0%, #15141c 58%, #342419 100%)',
    thumbnailUrl: 'https://i.ytimg.com/vi/Jbdiu4ZPjrE/hqdefault.jpg',
    cues: [],
  },
  {
    videoId: 'ivWUZf2-M_U',
    title: 'Scams (Full Episode) | Trafficked with Mariana Van Zeller',
    channelName: 'National Geographic',
    viewsText: '2.6M views',
    publishedText: 'Full Episode',
    durationText: '47:22',
    durationSeconds: 2842,
    category: '纪录片',
    accentGradient: 'linear-gradient(135deg, #241b2c 0%, #121218 58%, #2d2018 100%)',
    thumbnailUrl: 'https://i.ytimg.com/vi/ivWUZf2-M_U/hqdefault.jpg',
    cues: [],
  },
  {
    videoId: '5XfCVk2gZCY',
    title: 'Romance Scams (Full Episode) | Trafficked with Mariana Van Zeller',
    channelName: 'National Geographic',
    viewsText: '1.6M views',
    publishedText: 'Full Episode',
    durationText: '44:25',
    durationSeconds: 2665,
    category: '访谈',
    accentGradient: 'linear-gradient(135deg, #272019 0%, #141318 60%, #1f2233 100%)',
    thumbnailUrl: 'https://i.ytimg.com/vi/5XfCVk2gZCY/hqdefault.jpg',
    cues: [],
  },
  {
    videoId: 'aircAruvnKk',
    title: 'But what is a neural network? | Deep learning chapter 1',
    channelName: '3Blue1Brown',
    viewsText: '18M views',
    publishedText: 'Deep Learning',
    durationText: '19:13',
    durationSeconds: 1153,
    category: '科技',
    accentGradient: 'linear-gradient(135deg, #16182c 0%, #0f1017 58%, #2a1c42 100%)',
    thumbnailUrl: 'https://i.ytimg.com/vi/aircAruvnKk/hqdefault.jpg',
    cues: [],
  },
  {
    videoId: 'UF8uR6Z6KLc',
    title: "Steve Jobs' 2005 Stanford Commencement Address",
    channelName: 'Stanford',
    viewsText: '45M views',
    publishedText: 'Classic Speech',
    durationText: '15:04',
    durationSeconds: 904,
    category: '英语学习',
    accentGradient: 'linear-gradient(135deg, #1d2126 0%, #121216 60%, #27222b 100%)',
    thumbnailUrl: 'https://i.ytimg.com/vi/UF8uR6Z6KLc/hqdefault.jpg',
    cues: [],
  },
  {
    videoId: 'dQw4w9WgXcQ',
    title: 'Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)',
    channelName: 'Rick Astley',
    viewsText: '1.6B views',
    publishedText: 'Classic',
    durationText: '03:33',
    durationSeconds: 213,
    category: '播客',
    accentGradient: 'linear-gradient(135deg, #1c192d 0%, #111116 60%, #2e203e 100%)',
    thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    cues: [],
  },
]

export const BROWSE_CATEGORIES = ['全部', '科技', '纪录片', '播客', '英语学习', '访谈'] as const
