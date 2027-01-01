import { MoreVertical, PanelRight, Settings, X } from 'lucide-react'

interface StudyTopBarProps {
  title: string
  isSidebarCollapsed: boolean
  isPortrait: boolean
  isMoreMenuOpen: boolean
  floating?: boolean
  closeLabel?: string
  isQualityActive?: boolean
  onClose: () => void
  onOpenQuality?: () => void
  onToggleSidebar: () => void
  onToggleMoreMenu: () => void
}

/**
 * 学习页极简降噪顶栏（对齐 Trancy 实机参考图）
 * 仅保留返回/退出全屏 `✕` + 单行视频标题 +（全屏态右上角画质）+ 布局切换 + `⋮` 更多菜单。
 */
export function StudyTopBar({
  title,
  isSidebarCollapsed,
  isPortrait,
  isMoreMenuOpen,
  floating = false,
  closeLabel = '返回浏览',
  isQualityActive = false,
  onClose,
  onOpenQuality,
  onToggleSidebar,
  onToggleMoreMenu,
}: StudyTopBarProps) {
  return (
    <header
      style={{
        height: floating ? '58px' : 'calc(54px + var(--safe-top))',
        paddingTop: floating ? '0' : 'var(--safe-top)',
        paddingLeft: floating ? '16px' : 'calc(16px + var(--safe-left))',
        paddingRight: floating ? '16px' : 'calc(16px + var(--safe-right))',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        flexShrink: 0,
        background: floating ? 'var(--bg-float-top)' : 'var(--bg-canvas)',
      }}
    >
      <button
        type="button"
        className="circle-icon-btn"
        aria-label={closeLabel}
        title={closeLabel}
        onClick={onClose}
      >
        <X size={18} />
      </button>

      <h1
        style={{
          flex: 1,
          minWidth: 0,
          margin: 0,
          fontSize: '15px',
          fontWeight: 600,
          color: 'var(--text-primary)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {title || 'YouTube 学习视频'}
      </h1>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
        {onOpenQuality ? (
          <button
            type="button"
            className={`circle-icon-btn ${isQualityActive ? 'is-active' : ''}`}
            aria-label="调节视频画质"
            title="调节视频画质"
            onClick={onOpenQuality}
          >
            <Settings size={17} />
          </button>
        ) : null}

        {!isPortrait ? (
          <button
            type="button"
            className={`circle-icon-btn ${isSidebarCollapsed ? 'is-active' : ''}`}
            aria-label={isSidebarCollapsed ? '展开台词分栏' : '收起台词栏并全屏播放'}
            title={isSidebarCollapsed ? '展开台词分栏' : '收起台词栏并全屏播放'}
            onClick={onToggleSidebar}
          >
            <PanelRight size={17} />
          </button>
        ) : null}

        <button
          type="button"
          className={`circle-icon-btn ${isMoreMenuOpen ? 'is-active' : ''}`}
          aria-label="更多选项"
          onClick={onToggleMoreMenu}
        >
          <MoreVertical size={17} />
        </button>
      </div>
    </header>
  )
}
