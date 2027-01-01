import { useEffect, useState, type ClipboardEvent, type FormEvent } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  LogIn,
  Palette,
  RotateCw,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react'
import type { ThemeId } from '@/types/subtitle'
import { isYouTubeUrl } from '@/services/url-validator'
import { getNextThemeId, getThemePreset } from '@/styles/themes'

interface BrowseTopBarProps {
  isSignedIn: boolean
  canGoBack: boolean
  canGoForward: boolean
  isRefreshing: boolean
  theme: ThemeId
  searchQuery: string
  onSearchQueryChange: (query: string) => void
  onBack: () => void
  onForward: () => void
  onReload: () => void
  onSubmitInput: (rawInput: string) => void
  onChangeTheme: (theme: ThemeId) => void
  onOpenAccountMenu: () => void
  onOpenSettings: () => void
}

/**
 * 浏览首页极简顶栏（搜索框 + 粘贴站内链接即刻跳转 + 可用刷新与登录入口）
 */
export function BrowseTopBar({
  isSignedIn,
  canGoBack,
  canGoForward,
  isRefreshing,
  theme,
  searchQuery,
  onSearchQueryChange,
  onBack,
  onForward,
  onReload,
  onSubmitInput,
  onChangeTheme,
  onOpenAccountMenu,
  onOpenSettings,
}: BrowseTopBarProps) {
  const [inputValue, setInputValue] = useState(searchQuery)
  const currentPreset = getThemePreset(theme)

  useEffect(() => {
    setInputValue(searchQuery)
  }, [searchQuery])

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault()
    const trimmed = inputValue.trim()
    if (!trimmed) {
      onSearchQueryChange('')
      return
    }
    onSubmitInput(trimmed)
    if (isYouTubeUrl(trimmed)) {
      setInputValue('')
    }
  }

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>): void => {
    const pasted = event.clipboardData?.getData('text')?.trim() ?? ''
    if (!pasted) return
    if (isYouTubeUrl(pasted)) {
      event.preventDefault()
      setInputValue('')
      onSubmitInput(pasted)
    }
  }

  const handleQuickPasteButton = async (): Promise<void> => {
    if (!navigator.clipboard?.readText) return
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (!text) return
      if (isYouTubeUrl(text)) {
        setInputValue('')
        onSubmitInput(text)
      } else {
        setInputValue(text)
        onSearchQueryChange(text)
      }
    } catch {
      // 用户拒绝或非安全上下文时静默忽略
    }
  }

  const handleClear = (): void => {
    setInputValue('')
    onSearchQueryChange('')
  }

  return (
    <header
      style={{
        height: 'calc(60px + var(--safe-top))',
        paddingTop: 'var(--safe-top)',
        paddingLeft: 'calc(16px + var(--safe-left))',
        paddingRight: 'calc(16px + var(--safe-right))',
        backgroundColor: 'var(--bg-canvas)',
        borderBottom: '1px solid var(--border-hairline)',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        flexShrink: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <button
          type="button"
          className="circle-icon-btn"
          aria-label="后退"
          disabled={!canGoBack}
          onClick={onBack}
        >
          <ChevronLeft size={18} />
        </button>
        <button
          type="button"
          className="circle-icon-btn"
          aria-label="前进"
          disabled={!canGoForward}
          onClick={onForward}
        >
          <ChevronRight size={18} />
        </button>
        <button
          type="button"
          className="circle-icon-btn"
          aria-label="刷新页面"
          title="刷新推荐视频 / 当前搜索结果"
          disabled={isRefreshing}
          onClick={onReload}
        >
          <RotateCw size={16} className={isRefreshing ? 'spin-icon' : undefined} />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        style={{
          flex: 1,
          minWidth: 0,
          maxWidth: '640px',
          margin: '0 auto',
          height: '38px',
          borderRadius: 'var(--radius-pill)',
          backgroundColor: 'var(--bg-input)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 8px 0 14px',
        }}
      >
        <Search size={15} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
        <input
          type="search"
          enterKeyHint="search"
          value={inputValue}
          onChange={(e) => {
            const next = e.target.value
            setInputValue(next)
            if (!next.trim()) {
              onSearchQueryChange('')
            } else if (!isYouTubeUrl(next)) {
              onSearchQueryChange(next)
            }
          }}
          onPaste={handlePaste}
          placeholder="搜索 YouTube 视频，或粘贴站内链接直达"
          aria-label="搜索 YouTube 视频或粘贴站内链接"
          style={{
            flex: 1,
            minWidth: 0,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            fontSize: '14px',
            color: 'var(--text-primary)',
            userSelect: 'text',
          }}
        />
        {inputValue ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="清空搜索"
            title="清空"
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-secondary)',
              flexShrink: 0,
            }}
          >
            <X size={14} />
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            void handleQuickPasteButton()
          }}
          aria-label="粘贴并跳转"
          title="读取剪贴板中的 YouTube 链接并跳转"
          style={{
            width: '28px',
            height: '28px',
            borderRadius: '50%',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-secondary)',
            flexShrink: 0,
          }}
        >
          <ClipboardPaste size={14} />
        </button>
      </form>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
        <button
          type="button"
          className="circle-icon-btn"
          aria-label={`切换配色（当前：${currentPreset.name}）`}
          title={`切换配色（当前：${currentPreset.name}，点击轮换）`}
          onClick={() => onChangeTheme(getNextThemeId(theme))}
          style={{ position: 'relative' }}
        >
          <Palette size={16} />
          <span
            style={{
              position: 'absolute',
              right: '4px',
              bottom: '4px',
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: currentPreset.swatchColor,
              border: '1.5px solid var(--bg-circle-btn)',
            }}
          />
        </button>

        {isSignedIn ? (
          <button
            type="button"
            onClick={onOpenAccountMenu}
            aria-label="YouTube 账号"
            title="已登录 YouTube 账号，点击管理"
            style={{
              position: 'relative',
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              backgroundColor: 'var(--bg-avatar)',
              border: '1px solid var(--accent-border)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <User size={17} color="var(--accent-bright)" />
            <span
              style={{
                position: 'absolute',
                right: '-1px',
                bottom: '-1px',
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                backgroundColor: 'var(--accent)',
                border: '2px solid var(--bg-canvas)',
              }}
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAccountMenu}
            aria-label="登录 YouTube"
            style={{
              height: '36px',
              padding: '0 13px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--accent-tint-medium)',
              border: '1px solid var(--accent-border)',
              color: 'var(--accent-bright)',
              fontSize: '13px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <LogIn size={14} />
            <span>登录</span>
          </button>
        )}

        <button
          type="button"
          className="circle-icon-btn"
          aria-label="打开设置"
          onClick={onOpenSettings}
        >
          <Settings size={17} />
        </button>
      </div>
    </header>
  )
}
