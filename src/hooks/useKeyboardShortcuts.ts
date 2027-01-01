import { useEffect } from 'react'

export interface KeyboardShortcutHandlers {
  enabled: boolean
  onTogglePlay: () => void
  onPrevCue: () => void
  onNextCue: () => void
  onToggleLoop: () => void
  onCycleDisplayMode: () => void
  onToggleFullscreen: () => void
}

/**
 * 外接键盘精听快捷键 Hook（iPad 妙控键盘 / 蓝牙键盘）
 * Space 播放/暂停，← / → 上一句/下一句，R 单句循环，M 切换字幕遮罩，F 全屏/分栏
 */
export function useKeyboardShortcuts(handlers: KeyboardShortcutHandlers): void {
  const {
    enabled,
    onTogglePlay,
    onPrevCue,
    onNextCue,
    onToggleLoop,
    onCycleDisplayMode,
    onToggleFullscreen,
  } = handlers

  useEffect(() => {
    if (!enabled) return

    const handleKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return
      }

      switch (event.code) {
        case 'Space':
          event.preventDefault()
          onTogglePlay()
          break
        case 'ArrowLeft':
          event.preventDefault()
          onPrevCue()
          break
        case 'ArrowRight':
          event.preventDefault()
          onNextCue()
          break
        case 'KeyR':
          event.preventDefault()
          onToggleLoop()
          break
        case 'KeyM':
          event.preventDefault()
          onCycleDisplayMode()
          break
        case 'KeyF':
          event.preventDefault()
          onToggleFullscreen()
          break
        default:
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    enabled,
    onCycleDisplayMode,
    onNextCue,
    onPrevCue,
    onToggleFullscreen,
    onToggleLoop,
    onTogglePlay,
  ])
}
