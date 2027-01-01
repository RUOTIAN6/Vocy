import type { ChangeEvent } from 'react'
import { formatTimestamp } from '@/services/url-validator'

interface ProgressScrubberProps {
  currentTime: number
  duration: number
  onSeek: (time: number) => void
}

/**
 * 独立细长薰衣草紫进度条
 * 左侧当前时间，中间可拖拽轨道与白圆点，右侧总时长。
 */
export function ProgressScrubber({ currentTime, duration, onSeek }: ProgressScrubberProps) {
  const safeDuration = Math.max(duration, 1)
  const clampedTime = Math.max(0, Math.min(safeDuration, currentTime))
  const progressPercent = (clampedTime / safeDuration) * 100
  const showHours = duration >= 3600

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    onSeek(Number(event.target.value))
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '2px 2px',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          fontSize: '12px',
          color: 'var(--text-secondary)',
          fontVariantNumeric: 'tabular-nums',
          minWidth: showHours ? '54px' : '38px',
        }}
      >
        {formatTimestamp(clampedTime)}
      </span>

      <div style={{ flex: 1, position: 'relative', height: '22px', display: 'flex', alignItems: 'center' }}>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            height: '3px',
            borderRadius: '99px',
            backgroundColor: 'var(--bg-track)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 0,
            width: `${progressPercent}%`,
            height: '3px',
            borderRadius: '99px',
            background: 'linear-gradient(90deg, var(--accent), var(--accent-bright))',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: `calc(${progressPercent}% - 6px)`,
            width: '12px',
            height: '12px',
            borderRadius: '50%',
            backgroundColor: '#ffffff',
            boxShadow: '0 0 0 3px var(--accent-ring)',
            pointerEvents: 'none',
          }}
        />
        <input
          type="range"
          min={0}
          max={safeDuration}
          step={0.1}
          value={clampedTime}
          onChange={handleChange}
          aria-label="播放进度"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            opacity: 0,
            cursor: 'pointer',
            margin: 0,
          }}
        />
      </div>

      <span
        style={{
          fontSize: '12px',
          color: 'var(--text-secondary)',
          fontVariantNumeric: 'tabular-nums',
          minWidth: showHours ? '54px' : '38px',
          textAlign: 'right',
        }}
      >
        {formatTimestamp(duration)}
      </span>
    </div>
  )
}
