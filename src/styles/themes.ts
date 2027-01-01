import type { ThemeId } from '@/types/subtitle'

export interface ThemePreset {
  id: ThemeId
  name: string
  shortName: string
  swatchColor: string
  previewBg: string
  bodyBg: string
  isLight: boolean
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'amber',
    name: '暗夜琥珀',
    shortName: '琥珀',
    swatchColor: '#f59e0b',
    previewBg: '#0d0b0a',
    bodyBg: '#0d0b0a',
    isLight: false,
  },
  {
    id: 'ocean',
    name: '极夜冰蓝',
    shortName: '冰蓝',
    swatchColor: '#3b82f6',
    previewBg: '#090c12',
    bodyBg: '#090c12',
    isLight: false,
  },
  {
    id: 'emerald',
    name: '森境翡翠',
    shortName: '翡翠',
    swatchColor: '#10b981',
    previewBg: '#090e0c',
    bodyBg: '#090e0c',
    isLight: false,
  },
  {
    id: 'paper',
    name: '日光纸感',
    shortName: '纸感',
    swatchColor: '#4f46e5',
    previewBg: '#f3f4f6',
    bodyBg: '#f3f4f6',
    isLight: true,
  },
  {
    id: 'trancy',
    name: '经典黑紫',
    shortName: '黑紫',
    swatchColor: '#8b5cf6',
    previewBg: '#0b0b0e',
    bodyBg: '#0b0b0e',
    isLight: false,
  },
]

export function getThemePreset(id: ThemeId): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0]
}

export function getNextThemeId(current: ThemeId): ThemeId {
  const idx = THEME_PRESETS.findIndex((t) => t.id === current)
  if (idx === -1) return THEME_PRESETS[0].id
  return THEME_PRESETS[(idx + 1) % THEME_PRESETS.length].id
}
