export interface LongPressControllerOptions {
  holdDelayMs?: number
  moveTolerancePx?: number
  suppressClickMs?: number
  onStartBoost: () => void
  onEndBoost: () => void
}

export interface LongPressController {
  handlePointerDown: (pointerId: number, clientX: number, clientY: number) => void
  handlePointerMove: (pointerId: number, clientX: number, clientY: number) => void
  handlePointerEnd: (pointerId?: number) => void
  shouldSuppressClick: () => boolean
  cancel: () => void
}

/**
 * 纯函数风格长按倍速状态机
 * NOTE: 独立于 React 便于使用假时钟做完整边界单测，确保在短按、滑移、失焦与松手等场景下
 * 倍速状态都能精确进入与恢复，绝不卡死在 2.0x。
 */
export function createLongPressController(
  options: LongPressControllerOptions,
): LongPressController {
  const holdDelayMs = options.holdDelayMs ?? 320
  const moveTolerancePx = options.moveTolerancePx ?? 14
  const suppressClickMs = options.suppressClickMs ?? 450

  let timer: ReturnType<typeof setTimeout> | null = null
  let activePointerId: number | null = null
  let startX = 0
  let startY = 0
  let isHolding = false
  let suppressClickUntil = 0

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const endHoldingIfNeeded = (suppressTrailingClick: boolean): void => {
    clearTimer()
    activePointerId = null
    if (isHolding) {
      isHolding = false
      if (suppressTrailingClick) {
        suppressClickUntil = Date.now() + suppressClickMs
      }
      options.onEndBoost()
    }
  }

  return {
    handlePointerDown(pointerId: number, clientX: number, clientY: number): void {
      if (activePointerId !== null && activePointerId !== pointerId) {
        return
      }
      clearTimer()
      activePointerId = pointerId
      startX = clientX
      startY = clientY
      isHolding = false

      timer = setTimeout(() => {
        timer = null
        if (activePointerId !== pointerId) return
        isHolding = true
        options.onStartBoost()
      }, holdDelayMs)
    },

    handlePointerMove(pointerId: number, clientX: number, clientY: number): void {
      if (activePointerId !== pointerId) return
      // NOTE: 尚未触发长按前若手指明显滑移，则取消计时避免与滑动手势冲突；
      // 一旦已进入倍速状态，允许手指轻微晃动不断开。
      if (isHolding) return
      const dx = clientX - startX
      const dy = clientY - startY
      if (Math.hypot(dx, dy) > moveTolerancePx) {
        clearTimer()
        activePointerId = null
      }
    },

    handlePointerEnd(pointerId?: number): void {
      if (pointerId !== undefined && activePointerId !== null && activePointerId !== pointerId) {
        return
      }
      endHoldingIfNeeded(true)
    },

    shouldSuppressClick(): boolean {
      return Date.now() < suppressClickUntil
    },

    cancel(): void {
      endHoldingIfNeeded(false)
    },
  }
}
