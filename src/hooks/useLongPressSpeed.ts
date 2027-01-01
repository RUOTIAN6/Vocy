import {
  useEffect,
  useMemo,
  useRef,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { createLongPressController } from '@/services/long-press-controller'

export interface UseLongPressSpeedOptions {
  enabled: boolean
  holdDelayMs?: number
  moveTolerancePx?: number
  onStartBoost: () => void
  onEndBoost: () => void
  onShortTap?: () => void
  onDoubleTap?: () => void
}

const DOUBLE_TAP_DELAY_MS = 220

/**
 * 视频舞台长按倍速播放手势 Hook
 * 统一处理单击（与双击自动互斥消抖）、双击、长按 2.0x 倍速及松手/失焦/切后台自动恢复，并屏蔽原生上下文菜单。
 */
export function useLongPressSpeed({
  enabled,
  holdDelayMs = 320,
  moveTolerancePx = 14,
  onStartBoost,
  onEndBoost,
  onShortTap,
  onDoubleTap,
}: UseLongPressSpeedOptions) {
  const callbacksRef = useRef({ onStartBoost, onEndBoost, onShortTap, onDoubleTap })
  callbacksRef.current = { onStartBoost, onEndBoost, onShortTap, onDoubleTap }
  const singleTapTimerRef = useRef<number | null>(null)

  const clearSingleTapTimer = (): void => {
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current)
      singleTapTimerRef.current = null
    }
  }

  const controller = useMemo(
    () =>
      createLongPressController({
        holdDelayMs,
        moveTolerancePx,
        onStartBoost: () => callbacksRef.current.onStartBoost(),
        onEndBoost: () => callbacksRef.current.onEndBoost(),
      }),
    [holdDelayMs, moveTolerancePx],
  )

  useEffect(() => {
    if (!enabled) {
      clearSingleTapTimer()
      controller.cancel()
    }
  }, [controller, enabled])

  useEffect(() => {
    const handleAbort = (): void => {
      clearSingleTapTimer()
      controller.cancel()
    }
    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') {
        clearSingleTapTimer()
        controller.cancel()
      }
    }
    window.addEventListener('blur', handleAbort)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      clearSingleTapTimer()
      window.removeEventListener('blur', handleAbort)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      controller.cancel()
    }
  }, [controller])

  return useMemo(
    () => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (!enabled) return
        // 仅响应主按键（鼠标左键或触摸/笔）
        if (event.pointerType === 'mouse' && event.button !== 0) return
        try {
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          // 部分环境或合成事件可能不支持 pointer capture，静默忽略
        }
        controller.handlePointerDown(event.pointerId, event.clientX, event.clientY)
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (!enabled) return
        controller.handlePointerMove(event.pointerId, event.clientX, event.clientY)
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        controller.handlePointerEnd(event.pointerId)
      },
      onPointerCancel: (event: PointerEvent<HTMLElement>) => {
        controller.handlePointerEnd(event.pointerId)
      },
      onLostPointerCapture: (event: PointerEvent<HTMLElement>) => {
        controller.handlePointerEnd(event.pointerId)
      },
      onClick: (event: MouseEvent<HTMLElement>) => {
        if (controller.shouldSuppressClick()) {
          clearSingleTapTimer()
          event.preventDefault()
          event.stopPropagation()
          return
        }
        const shortTap = callbacksRef.current.onShortTap
        if (!shortTap) return
        // NOTE: 同时绑定单击与双击时延迟 220ms 执行单击，避免双击暂停时下方进度条闪一下
        if (callbacksRef.current.onDoubleTap) {
          clearSingleTapTimer()
          singleTapTimerRef.current = window.setTimeout(() => {
            singleTapTimerRef.current = null
            callbacksRef.current.onShortTap?.()
          }, DOUBLE_TAP_DELAY_MS)
        } else {
          shortTap()
        }
      },
      onDoubleClick: (event: MouseEvent<HTMLElement>) => {
        clearSingleTapTimer()
        if (controller.shouldSuppressClick()) {
          event.preventDefault()
          event.stopPropagation()
          return
        }
        if (callbacksRef.current.onDoubleTap) {
          event.preventDefault()
          event.stopPropagation()
          callbacksRef.current.onDoubleTap()
        }
      },
      onContextMenu: (event: MouseEvent<HTMLElement>) => {
        event.preventDefault()
      },
    }),
    [controller, enabled],
  )
}
