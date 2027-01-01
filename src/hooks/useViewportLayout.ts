import { useCallback, useEffect, useState } from 'react'

const SPLIT_RATIO_KEY = 'ytlearn_split_ratio_v1'
const DEFAULT_SPLIT_RATIO = 0.65
const MIN_SPLIT_RATIO = 0.45
const MAX_SPLIT_RATIO = 0.78

function readInitialSplitRatio(): number {
  try {
    const raw = localStorage.getItem(SPLIT_RATIO_KEY)
    const value = raw ? Number(raw) : DEFAULT_SPLIT_RATIO
    if (Number.isFinite(value)) {
      return Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, value))
    }
  } catch {
    // 忽略读取失败
  }
  return DEFAULT_SPLIT_RATIO
}

/**
 * 视口布局与分栏比例控制 Hook
 * - 横屏收起右侧台词栏即进入「Edge-to-Edge 真全屏 + 悬浮双语字幕」模式
 * - 竖屏自动切换为上下分栏
 */
export function useViewportLayout() {
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1194,
    height: typeof window !== 'undefined' ? window.innerHeight : 834,
  }))
  const [splitRatio, setSplitRatioState] = useState<number>(readInitialSplitRatio)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)

  useEffect(() => {
    const handleResize = (): void => {
      setViewport({ width: window.innerWidth, height: window.innerHeight })
    }
    window.addEventListener('resize', handleResize)
    window.addEventListener('orientationchange', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('orientationchange', handleResize)
    }
  }, [])

  const isPortrait = viewport.height > viewport.width || viewport.width < 768
  // 横竖屏点击全屏按钮均统一进入本应用 Edge-to-Edge 全屏悬浮字幕页
  const isFullscreenCinema = isSidebarCollapsed

  const setSplitRatio = useCallback((ratio: number) => {
    const clamped = Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, ratio))
    setSplitRatioState(clamped)
    try {
      localStorage.setItem(SPLIT_RATIO_KEY, String(Number(clamped.toFixed(3))))
    } catch {
      // 忽略写入失败
    }
  }, [])

  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => !prev)
  }, [])

  const expandSidebar = useCallback(() => {
    setIsSidebarCollapsed(false)
  }, [])

  return {
    viewport,
    isPortrait,
    isFullscreenCinema,
    splitRatio,
    isSidebarCollapsed,
    setSplitRatio,
    toggleSidebar,
    expandSidebar,
  }
}
