import type { SubtitleCue } from '@/types/subtitle'

export interface LineLoopWindow {
  startTime: number
  endTime: number
}

const MIN_LINE_WINDOW_SECONDS = 0.25
const NEXT_LINE_GUARD_SECONDS = 0.03
const DEFAULT_LOOP_COOLDOWN_MS = 380

/**
 * 二分查找定位当前播放时刻对应的字幕行索引 O(log N)
 */
export function findCueIndexAtTime(cues: SubtitleCue[], time: number): number {
  if (cues.length === 0) return -1
  let low = 0
  let high = cues.length - 1
  let candidate = -1

  while (low <= high) {
    const mid = (low + high) >> 1
    if (cues[mid].startTime <= time) {
      candidate = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return candidate
}

/**
 * 计算单行字幕的循环时间窗口
 * NOTE: YouTube 相邻字幕间隔常仅 0.04s，若直接叠加 200ms 句尾缓冲会滑入下一行。
 * 当存在下一行字幕时，严格将终点裁剪至下一行起点前 30ms，保证只循环当前这一行。
 */
export function computeLineLoopWindow(
  cue: SubtitleCue,
  nextCue: SubtitleCue | null,
  tailBufferMs: number,
): LineLoopWindow {
  const startTime = Math.max(0, cue.startTime)
  const rawEnd = Math.max(startTime + MIN_LINE_WINDOW_SECONDS, cue.endTime) + Math.max(0, tailBufferMs) / 1000

  if (nextCue && nextCue.startTime > startTime) {
    const strictLineCap = Math.max(
      startTime + MIN_LINE_WINDOW_SECONDS,
      nextCue.startTime - NEXT_LINE_GUARD_SECONDS,
    )
    return {
      startTime,
      endTime: Math.min(rawEnd, strictLineCap),
    }
  }

  return {
    startTime,
    endTime: rawEnd,
  }
}

/**
 * 判断当前时刻是否应触发跳回单行起点（带冷却防止 seek 生效前的旧帧重复跳转）
 */
export function shouldTriggerLineLoop(params: {
  currentTime: number
  loopWindow: LineLoopWindow
  nowMs: number
  lastSeekAtMs: number
  cooldownMs?: number
}): boolean {
  const {
    currentTime,
    loopWindow,
    nowMs,
    lastSeekAtMs,
    cooldownMs = DEFAULT_LOOP_COOLDOWN_MS,
  } = params

  if (currentTime < loopWindow.endTime) {
    return false
  }
  return nowMs - lastSeekAtMs >= cooldownMs
}
