import {
  CaptionsOff,
  Ear,
  Languages,
  List,
  Pause,
  Play,
  Repeat1,
  SkipBack,
  SkipForward,
  Type,
} from 'lucide-react'
import type { SubtitleDisplayMode } from '@/types/subtitle'

interface ListeningControlDockProps {
  isPlaying: boolean
  isLooping: boolean
  playbackRate: number
  isHoldSpeedBoosted?: boolean
  displayMode: SubtitleDisplayMode
  compact?: boolean
  onTogglePlay: () => void
  onPrevCue: () => void
  onNextCue: () => void
  onToggleLoop: () => void
  onCycleRate: () => void
  onChangeMode: (mode: SubtitleDisplayMode) => void
  onCycleMode: () => void
}

const SPEED_OPTIONS = [0.5, 0.75, 0.85, 1.0, 1.25, 1.5, 2.0]

const MODE_ITEMS: Array<{
  mode: SubtitleDisplayMode
  label: string
  icon: typeof Languages
}> = [
  { mode: 'bilingual', label: '双语', icon: Languages },
  { mode: 'englishOnly', label: '仅英', icon: Type },
  { mode: 'chineseOnly', label: '仅中', icon: List },
  { mode: 'blind', label: '盲听', icon: Ear },
  { mode: 'none', label: '无字幕', icon: CaptionsOff },
]

export function getNextPlaybackRate(current: number): number {
  const idx = SPEED_OPTIONS.findIndex((s) => Math.abs(s - current) < 0.04)
  if (idx === -1) return 1.0
  return SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]
}

export function getModeShortLabel(mode: SubtitleDisplayMode): string {
  return MODE_ITEMS.find((item) => item.mode === mode)?.label ?? '双语'
}

/**
 * 一体化深炭灰精听控制面板
 * - 横屏分栏态：上下两层（上层宽松 5 键精听，下层极细分割线隔开 4 等分模式格）
 * - 竖屏 & 全屏 OSD 态：单行紧凑控制条
 */
export function ListeningControlDock({
  isPlaying,
  isLooping,
  playbackRate,
  isHoldSpeedBoosted = false,
  displayMode,
  compact = false,
  onTogglePlay,
  onPrevCue,
  onNextCue,
  onToggleLoop,
  onCycleRate,
  onChangeMode,
  onCycleMode,
}: ListeningControlDockProps) {
  const rateLabel = `${Number.isInteger(playbackRate) ? playbackRate.toFixed(1) : playbackRate}x`

  if (compact) {
    return (
      <div
        style={{
          height: '58px',
          padding: '0 14px',
          borderRadius: 'var(--radius-panel)',
          backgroundColor: 'var(--bg-panel)',
          border: '1px solid var(--border-hairline)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          onClick={onCycleRate}
          aria-label="切换倍速"
          style={{
            minWidth: '48px',
            height: '36px',
            fontSize: '14px',
            fontWeight: isHoldSpeedBoosted ? 700 : 500,
            color: isHoldSpeedBoosted ? 'var(--accent-bright)' : 'var(--text-primary)',
            fontVariantNumeric: 'tabular-nums',
            transition: 'color 0.14s ease',
          }}
        >
          {rateLabel}
        </button>

        <button type="button" onClick={onPrevCue} aria-label="上一句" style={{ padding: '8px' }}>
          <SkipBack size={20} fill="currentColor" color="var(--text-primary)" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? '暂停' : '播放'}
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '50%',
            backgroundColor: 'var(--bg-play-disc)',
            color: 'var(--play-disc-fg)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" style={{ marginLeft: '2px' }} />}
        </button>

        <button type="button" onClick={onNextCue} aria-label="下一句" style={{ padding: '8px' }}>
          <SkipForward size={20} fill="currentColor" color="var(--text-primary)" />
        </button>

        <button
          type="button"
          onClick={onToggleLoop}
          aria-label="单句循环"
          style={{
            padding: '8px',
            color: isLooping ? 'var(--accent-bright)' : 'var(--text-secondary)',
          }}
        >
          <Repeat1 size={20} />
        </button>

        <button
          type="button"
          onClick={onCycleMode}
          aria-label="切换字幕显示模式"
          style={{
            padding: '6px 12px',
            borderRadius: 'var(--radius-pill)',
            backgroundColor: 'var(--accent-tint-medium)',
            border: '1px solid var(--accent-border)',
            color: 'var(--accent-bright)',
            fontSize: '12px',
            fontWeight: 600,
            whiteSpace: 'nowrap',
          }}
        >
          {getModeShortLabel(displayMode)}
        </button>
      </div>
    )
  }

  return (
    <div
      style={{
        borderRadius: 'var(--radius-panel)',
        backgroundColor: 'var(--bg-panel)',
        border: '1px solid var(--border-hairline)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
      }}
    >
      {/* 上层：宽松 5 键精听主控区 */}
      <div
        style={{
          height: '92px',
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          alignItems: 'center',
          justifyItems: 'center',
          padding: '0 12px',
        }}
      >
        <button
          type="button"
          onClick={onCycleRate}
          aria-label="切换播放倍速"
          style={{
            minWidth: '58px',
            height: '44px',
            borderRadius: '12px',
            fontSize: '16px',
            fontWeight: isHoldSpeedBoosted ? 700 : 500,
            color: isHoldSpeedBoosted ? 'var(--accent-bright)' : 'var(--text-primary)',
            fontVariantNumeric: 'tabular-nums',
            transition: 'color 0.14s ease',
          }}
        >
          {rateLabel}
        </button>

        <button
          type="button"
          onClick={onPrevCue}
          aria-label="上一句"
          style={{
            width: '52px',
            height: '48px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-primary)',
          }}
        >
          <SkipBack size={22} fill="currentColor" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? '暂停' : '播放'}
          style={{
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            backgroundColor: 'var(--bg-play-disc)',
            color: 'var(--play-disc-fg)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'transform 0.12s ease, background-color 0.14s ease',
          }}
        >
          {isPlaying ? (
            <Pause size={24} fill="currentColor" />
          ) : (
            <Play size={24} fill="currentColor" style={{ marginLeft: '2px' }} />
          )}
        </button>

        <button
          type="button"
          onClick={onNextCue}
          aria-label="下一句"
          style={{
            width: '52px',
            height: '48px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-primary)',
          }}
        >
          <SkipForward size={22} fill="currentColor" />
        </button>

        <button
          type="button"
          onClick={onToggleLoop}
          aria-label={isLooping ? '关闭单句循环' : '开启单句循环'}
          style={{
            width: '52px',
            height: '48px',
            borderRadius: '12px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: isLooping ? 'var(--accent-bright)' : 'var(--text-secondary)',
            backgroundColor: isLooping ? 'var(--accent-tint-medium)' : 'transparent',
            transition: 'color 0.14s ease, background-color 0.14s ease',
          }}
        >
          <Repeat1 size={22} />
        </button>
      </div>

      {/* 下层：5 等分字幕模式切换格 */}
      <div
        style={{
          height: '72px',
          borderTop: '1px solid var(--border-hairline)',
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
        }}
      >
        {MODE_ITEMS.map(({ mode, label, icon: Icon }, idx) => {
          const active = displayMode === mode
          return (
            <button
              key={mode}
              type="button"
              onClick={() => onChangeMode(mode)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                borderLeft: idx > 0 ? '1px solid var(--border-hairline)' : 'none',
                backgroundColor: active ? 'var(--accent-tint-subtle)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                transition: 'background-color 0.14s ease, color 0.14s ease',
              }}
            >
              <Icon size={20} color={active ? 'var(--accent-bright)' : 'var(--text-secondary)'} />
              <span style={{ fontSize: '12px', fontWeight: active ? 600 : 400 }}>{label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
