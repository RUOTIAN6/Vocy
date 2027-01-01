import { describe, expect, it } from 'vitest'
import type { SubtitleCue } from '@/types/subtitle'
import {
  computeLineLoopWindow,
  findCueIndexAtTime,
  shouldTriggerLineLoop,
} from '@/services/subtitle-loop'

function makeCue(id: string, startTime: number, endTime: number, text = 'Line'): SubtitleCue {
  return { id, startTime, endTime, text }
}

describe('subtitle-loop', () => {
  it('相邻字幕间隔仅 40ms 且缓冲为 200ms 时，将循环终点严格裁剪在下一行起点前 30ms', () => {
    const line1 = makeCue('c1', 10.0, 12.96)
    const line2 = makeCue('c2', 13.0, 16.0)

    const win = computeLineLoopWindow(line1, line2, 200)
    expect(win.startTime).toBe(10.0)
    expect(win.endTime).toBeCloseTo(12.97, 3)
    expect(win.endTime).toBeLessThan(line2.startTime)
  })

  it('相邻字幕存在充足静音间隔时保留完整句尾缓冲', () => {
    const line1 = makeCue('c1', 10.0, 12.0)
    const line2 = makeCue('c2', 13.5, 16.0)

    const win = computeLineLoopWindow(line1, line2, 200)
    expect(win.startTime).toBe(10.0)
    expect(win.endTime).toBeCloseTo(12.2, 3)
  })

  it('最后一行字幕没有下一行时保留完整句尾缓冲', () => {
    const lastLine = makeCue('c3', 20.0, 22.5)

    const win = computeLineLoopWindow(lastLine, null, 200)
    expect(win.startTime).toBe(20.0)
    expect(win.endTime).toBeCloseTo(22.7, 3)
  })

  it('达到单行终点且超过冷却时间才触发循环，即使轮询略微越界也拉回本行', () => {
    const loopWindow = { startTime: 10.0, endTime: 12.97 }

    expect(
      shouldTriggerLineLoop({
        currentTime: 12.9,
        loopWindow,
        nowMs: 5000,
        lastSeekAtMs: 0,
      }),
    ).toBe(false)

    // 轮询刚好越过下一行起点（13.05s > 13.0s），仍准确触发拉回本行
    expect(
      shouldTriggerLineLoop({
        currentTime: 13.05,
        loopWindow,
        nowMs: 5000,
        lastSeekAtMs: 0,
      }),
    ).toBe(true)

    // 冷却时间内不重复 seek，防止旧帧时间戳震荡
    expect(
      shouldTriggerLineLoop({
        currentTime: 13.05,
        loopWindow,
        nowMs: 5200,
        lastSeekAtMs: 5000,
      }),
    ).toBe(false)

    expect(
      shouldTriggerLineLoop({
        currentTime: 13.05,
        loopWindow,
        nowMs: 5400,
        lastSeekAtMs: 5000,
      }),
    ).toBe(true)
  })

  it('二分查找准确返回对应时间点所在的字幕行索引', () => {
    const cues = [
      makeCue('c1', 2.0, 4.0),
      makeCue('c2', 4.04, 6.5),
      makeCue('c3', 6.54, 9.0),
    ]
    expect(findCueIndexAtTime(cues, 1.0)).toBe(-1)
    expect(findCueIndexAtTime(cues, 2.0)).toBe(0)
    expect(findCueIndexAtTime(cues, 5.2)).toBe(1)
    expect(findCueIndexAtTime(cues, 12.0)).toBe(2)
  })
})
