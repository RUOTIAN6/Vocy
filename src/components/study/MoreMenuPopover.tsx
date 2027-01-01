import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import type { CaptionTrack, ThemeId, TranslationSource } from '@/types/subtitle'
import { THEME_PRESETS } from '@/styles/themes'
import {
  formatCurrentQualitySummary,
  type VideoQualityOption,
} from '@/services/video-quality'

interface MoreMenuPopoverProps {
  tracks: CaptionTrack[]
  selectedTrackLang: string
  translationSource: TranslationSource
  hasOfficialTranslations: boolean
  autoFollowScroll: boolean
  theme: ThemeId
  isNative: boolean
  isFullscreenCinema?: boolean
  preferredQuality: string
  currentQuality: string
  currentQualityLabel: string
  availableQualities: VideoQualityOption[]
  initialSubPanel?: 'root' | 'tracks' | 'quality' | 'source'
  onSelectTrack: (track: CaptionTrack) => void
  onSelectQuality: (quality: string) => void
  onEnterWebQualityAdjust?: () => void
  onChangeTranslationSource: (source: TranslationSource) => void
  onToggleAutoFollow: () => void
  onChangeTheme: (theme: ThemeId) => void
  onOpenSettings: () => void
  onClose: () => void
}

/**
 * 右上角 `⋮` 毛玻璃悬浮菜单
 * 收纳所有低频控制项（外观配色、字幕轨道、翻译来源、自动跟随滚动、自定义 API 设置），保持顶栏极致降噪。
 */
export function MoreMenuPopover({
  tracks,
  selectedTrackLang,
  translationSource,
  hasOfficialTranslations,
  autoFollowScroll,
  theme,
  isNative,
  preferredQuality,
  currentQuality,
  currentQualityLabel,
  availableQualities,
  initialSubPanel = 'root',
  onSelectTrack,
  onSelectQuality,
  onEnterWebQualityAdjust,
  onChangeTranslationSource,
  onToggleAutoFollow,
  onChangeTheme,
  onOpenSettings,
  onClose,
}: MoreMenuPopoverProps) {
  const [subPanel, setSubPanel] = useState<'root' | 'tracks' | 'quality' | 'source'>(initialSubPanel)

  const currentTrackName =
    tracks.find((t) => t.languageCode === selectedTrackLang)?.name ?? selectedTrackLang
  const qualitySummary = formatCurrentQualitySummary(
    preferredQuality,
    currentQuality,
    currentQualityLabel,
  )

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          top: 'calc(58px + var(--safe-top))',
          right: 'calc(16px + var(--safe-right))',
          width: '286px',
          borderRadius: 'var(--radius-popover)',
          backgroundColor: 'var(--bg-popover)',
          border: '1px solid var(--border-popover)',
          backdropFilter: 'blur(20px)',
          boxShadow: 'var(--bg-popover-shadow)',
          overflow: 'hidden',
        }}
      >
        {subPanel === 'root' ? (
          <div>
            <div style={{ ...rowStyle, cursor: 'default' }}>
              <span>外观配色</span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                {THEME_PRESETS.map((preset) => {
                  const active = preset.id === theme
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.name}
                      aria-label={`切换到${preset.name}配色`}
                      onClick={() => onChangeTheme(preset.id)}
                      style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        backgroundColor: preset.swatchColor,
                        border: preset.isLight
                          ? '2px solid #cbd5e1'
                          : '1.5px solid rgba(255,255,255,0.22)',
                        boxShadow: active
                          ? `0 0 0 2px var(--bg-popover), 0 0 0 4px ${preset.swatchColor}`
                          : 'none',
                        transform: active ? 'scale(1.06)' : 'scale(1)',
                        transition: 'transform 0.14s ease, box-shadow 0.14s ease',
                      }}
                    />
                  )
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSubPanel('tracks')}
              style={{ ...rowStyle, borderTop: '1px solid var(--border-subtle)' }}
            >
              <span>字幕轨道</span>
              <span style={rowValueStyle}>
                <span style={{ maxWidth: '125px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {currentTrackName}
                </span>
                <ChevronRight size={15} />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubPanel('quality')}
              style={{ ...rowStyle, borderTop: '1px solid var(--border-subtle)' }}
            >
              <span>视频画质</span>
              <span style={rowValueStyle}>
                <span style={{ maxWidth: '125px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {qualitySummary}
                </span>
                <ChevronRight size={15} />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubPanel('source')}
              style={{ ...rowStyle, borderTop: '1px solid var(--border-subtle)' }}
            >
              <span>翻译来源</span>
              <span style={rowValueStyle}>
                {translationSource === 'official' && hasOfficialTranslations ? '官方中文字幕' : 'AI 翻译'}
                <ChevronRight size={15} />
              </span>
            </button>

            <div style={{ ...rowStyle, borderTop: '1px solid var(--border-subtle)', cursor: 'default' }}>
              <span>自动跟随滚动</span>
              <button
                type="button"
                aria-label="切换自动跟随滚动"
                className={`yt-switch ${autoFollowScroll ? 'is-on' : ''}`}
                onClick={onToggleAutoFollow}
              >
                <span className="yt-switch-thumb" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenSettings()
              }}
              style={{ ...rowStyle, borderTop: '1px solid var(--border-subtle)' }}
            >
              <span>自定义 API 与设置</span>
              <ChevronRight size={15} color="var(--text-secondary)" />
            </button>
          </div>
        ) : null}

        {subPanel === 'tracks' ? (
          <div>
            <button
              type="button"
              onClick={() => setSubPanel('root')}
              style={{ ...rowStyle, color: 'var(--accent-bright)', fontWeight: 600 }}
            >
              ‹ 返回菜单
            </button>
            {tracks.length === 0 ? (
              <div style={{ padding: '14px 16px', fontSize: '13px', color: 'var(--text-dim)' }}>
                暂无可用字幕轨道
              </div>
            ) : (
              <div className="subtle-scroll" style={{ maxHeight: '220px' }}>
                {tracks.map((track) => {
                  const selected = track.languageCode === selectedTrackLang
                  return (
                    <button
                      key={`${track.languageCode}-${track.baseUrl}`}
                      type="button"
                      onClick={() => {
                        onSelectTrack(track)
                        onClose()
                      }}
                      style={{ ...rowStyle, borderTop: '1px solid var(--border-subtle)' }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {track.name}
                      </span>
                      {selected ? <Check size={16} color="var(--accent-bright)" /> : null}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ) : null}

        {subPanel === 'quality' ? (
          <div>
            <button
              type="button"
              onClick={() => setSubPanel('root')}
              style={{ ...rowStyle, color: 'var(--accent-bright)', fontWeight: 600 }}
            >
              ‹ 返回菜单
            </button>
            {isNative ? (
              <div className="subtle-scroll" style={{ maxHeight: '240px' }}>
                {availableQualities.map((option) => {
                  const selected =
                    preferredQuality === option.value ||
                    (preferredQuality === 'default' && option.value === 'auto')
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        onSelectQuality(option.value)
                        onClose()
                      }}
                      style={{ ...rowStyle, borderTop: '1px solid var(--border-subtle)' }}
                    >
                      <span>{option.label}</span>
                      {selected ? <Check size={16} color="var(--accent-bright)" /> : null}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  padding: '14px 16px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ fontSize: '13px', color: 'var(--text-primary)', fontWeight: 500 }}>
                  当前画质：{qualitySummary}
                </div>
                <div style={{ fontSize: '12.5px', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                  浏览器预览请通过视频右上角 ⚙ 齿轮切换画质（iPad 原生版支持在此直接切换）。
                </div>
                {onEnterWebQualityAdjust ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onEnterWebQualityAdjust()
                    }}
                    style={{
                      marginTop: '2px',
                      height: '36px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-on-solid)',
                      fontSize: '13px',
                      fontWeight: 600,
                    }}
                  >
                    打开播放器画质设置
                  </button>
                ) : null}
              </div>
            )}
          </div>
        ) : null}

        {subPanel === 'source' ? (
          <div>
            <button
              type="button"
              onClick={() => setSubPanel('root')}
              style={{ ...rowStyle, color: 'var(--accent-bright)', fontWeight: 600 }}
            >
              ‹ 返回菜单
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeTranslationSource('ai')
                onClose()
              }}
              style={{ ...rowStyle, borderTop: '1px solid var(--border-subtle)' }}
            >
              <span>AI 翻译（自定义 API）</span>
              {translationSource === 'ai' ? <Check size={16} color="var(--accent-bright)" /> : null}
            </button>
            <button
              type="button"
              disabled={!hasOfficialTranslations}
              onClick={() => {
                onChangeTranslationSource('official')
                onClose()
              }}
              style={{ ...rowStyle, borderTop: '1px solid var(--border-subtle)' }}
            >
              <span>官方中文字幕（0 Token）</span>
              {translationSource === 'official' && hasOfficialTranslations ? (
                <Check size={16} color="var(--accent-bright)" />
              ) : null}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

const rowStyle = {
  width: '100%',
  height: '50px',
  padding: '0 16px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '12px',
  fontSize: '14px',
  color: 'var(--text-primary)',
  textAlign: 'left' as const,
}

const rowValueStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  fontSize: '13px',
  color: 'var(--text-secondary)',
}
