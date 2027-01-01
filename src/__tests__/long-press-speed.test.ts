import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLongPressController } from '@/services/long-press-controller'

describe('createLongPressController', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-01-01T10:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('短按未达到阈值时不触发倍速且不抑制 click', () => {
    const onStartBoost = vi.fn()
    const onEndBoost = vi.fn()
    const controller = createLongPressController({
      holdDelayMs: 320,
      onStartBoost,
      onEndBoost,
    })

    controller.handlePointerDown(1, 100, 100)
    vi.advanceTimersByTime(200)
    controller.handlePointerEnd(1)
    vi.advanceTimersByTime(300)

    expect(onStartBoost).not.toHaveBeenCalled()
    expect(onEndBoost).not.toHaveBeenCalled()
    expect(controller.shouldSuppressClick()).toBe(false)
  })

  it('按住达 320ms 触发倍速，松手恢复原倍速并在 450ms 内抑制尾随 click', () => {
    const onStartBoost = vi.fn()
    const onEndBoost = vi.fn()
    const controller = createLongPressController({
      holdDelayMs: 320,
      suppressClickMs: 450,
      onStartBoost,
      onEndBoost,
    })

    controller.handlePointerDown(1, 100, 100)
    vi.advanceTimersByTime(320)
    expect(onStartBoost).toHaveBeenCalledTimes(1)
    expect(onEndBoost).not.toHaveBeenCalled()

    controller.handlePointerEnd(1)
    expect(onEndBoost).toHaveBeenCalledTimes(1)
    expect(controller.shouldSuppressClick()).toBe(true)

    vi.advanceTimersByTime(449)
    expect(controller.shouldSuppressClick()).toBe(true)
    vi.advanceTimersByTime(1)
    expect(controller.shouldSuppressClick()).toBe(false)
  })

  it('触发前手指滑移超过容差时自动取消长按', () => {
    const onStartBoost = vi.fn()
    const onEndBoost = vi.fn()
    const controller = createLongPressController({
      holdDelayMs: 320,
      moveTolerancePx: 14,
      onStartBoost,
      onEndBoost,
    })

    controller.handlePointerDown(1, 100, 100)
    controller.handlePointerMove(1, 120, 100) // 位移 20px > 14px
    vi.advanceTimersByTime(500)

    expect(onStartBoost).not.toHaveBeenCalled()
    expect(onEndBoost).not.toHaveBeenCalled()
  })

  it('进入倍速后允许手指大幅晃动不断开，直到松手才恢复', () => {
    const onStartBoost = vi.fn()
    const onEndBoost = vi.fn()
    const controller = createLongPressController({
      holdDelayMs: 320,
      moveTolerancePx: 14,
      onStartBoost,
      onEndBoost,
    })

    controller.handlePointerDown(1, 100, 100)
    vi.advanceTimersByTime(320)
    controller.handlePointerMove(1, 180, 160)
    expect(onStartBoost).toHaveBeenCalledTimes(1)
    expect(onEndBoost).not.toHaveBeenCalled()

    controller.handlePointerEnd(1)
    expect(onEndBoost).toHaveBeenCalledTimes(1)
  })

  it('cancel() 会在长按中立即幂等恢复倍速且不重复触发', () => {
    const onStartBoost = vi.fn()
    const onEndBoost = vi.fn()
    const controller = createLongPressController({
      holdDelayMs: 320,
      onStartBoost,
      onEndBoost,
    })

    controller.handlePointerDown(1, 100, 100)
    vi.advanceTimersByTime(320)
    controller.cancel()
    controller.cancel()
    controller.handlePointerEnd(1)

    expect(onStartBoost).toHaveBeenCalledTimes(1)
    expect(onEndBoost).toHaveBeenCalledTimes(1)
    expect(controller.shouldSuppressClick()).toBe(false)
  })
})
