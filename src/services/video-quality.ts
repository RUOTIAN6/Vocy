export interface VideoQualityOption {
  value: string
  label: string
}

/**
 * YouTube 画质代码从高到低的排序优先级
 */
export const QUALITY_ORDER = [
  'highres',
  'hd2160',
  'hd1440',
  'hd1080',
  'hd720',
  'large',
  'medium',
  'small',
  'tiny',
] as const

const QUALITY_LABEL_MAP: Record<string, string> = {
  auto: '自动',
  default: '自动',
  highres: '4K+',
  hd2160: '2160p 4K',
  hd1440: '1440p',
  hd1080: '1080p',
  hd720: '720p',
  large: '480p',
  medium: '360p',
  small: '240p',
  tiny: '144p',
}

const VALID_QUALITY_SET = new Set<string>(['auto', 'default', ...QUALITY_ORDER])

/**
 * 校验画质代码是否在 YouTube 支持的白名单内，防止非法参数注入原生脚本
 */
export function isValidQualityCode(code: string): boolean {
  return VALID_QUALITY_SET.has(code.trim().toLowerCase())
}

/**
 * 将 YouTube 画质代码格式化为中文/清晰度可读标签
 */
export function formatQualityLabel(code: string, customLabel?: string): string {
  const normalized = code.trim().toLowerCase()
  if (!normalized || normalized === 'auto' || normalized === 'default' || normalized === 'unknown') {
    return '自动'
  }
  const trimmedLabel = customLabel?.trim()
  // NOTE: 若原生播放器返回了带帧率的精确标签（如 1080p60），优先展示精确标签
  if (trimmedLabel && trimmedLabel.toLowerCase() !== normalized) {
    return trimmedLabel
  }
  return QUALITY_LABEL_MAP[normalized] ?? normalized
}

/**
 * 去重、过滤非法项并按清晰度从高到低归一化可用画质列表，始终将「自动」置顶
 */
export function normalizeQualityOptions(
  raw: Array<{ quality: string; label?: string }> | string[],
): VideoQualityOption[] {
  const optionMap = new Map<string, VideoQualityOption>()

  for (const item of raw) {
    const code = (typeof item === 'string' ? item : item.quality).trim().toLowerCase()
    const customLabel = typeof item === 'string' ? undefined : item.label
    if (!code || code === 'auto' || code === 'default' || code === 'unknown') {
      continue
    }
    if (!VALID_QUALITY_SET.has(code)) {
      continue
    }
    const existing = optionMap.get(code)
    const label = formatQualityLabel(code, customLabel)
    // 已有选项但当前项携带更具体的帧率标签时允许覆盖
    if (!existing || (customLabel?.trim() && customLabel.trim().toLowerCase() !== code)) {
      optionMap.set(code, { value: code, label })
    }
  }

  const ordered: VideoQualityOption[] = [{ value: 'auto', label: '自动' }]
  for (const code of QUALITY_ORDER) {
    const hit = optionMap.get(code)
    if (hit) {
      ordered.push(hit)
    }
  }
  return ordered
}

/**
 * 格式化菜单行右侧展示的当前画质摘要
 */
export function formatCurrentQualitySummary(
  preferredQuality: string,
  currentQuality: string,
  currentQualityLabel?: string,
): string {
  const preferred = preferredQuality.trim().toLowerCase() || 'auto'
  const current = currentQuality.trim().toLowerCase()
  const hasEffectiveCurrent =
    Boolean(current) && current !== 'auto' && current !== 'default' && current !== 'unknown'

  if (preferred === 'auto' || preferred === 'default') {
    return hasEffectiveCurrent
      ? `自动 (${formatQualityLabel(current, currentQualityLabel)})`
      : '自动'
  }

  // 若用户锁定画质且与当前实际播放档位一致，优先带上 60fps 等帧率标签
  const labelForPreferred = current === preferred ? currentQualityLabel : undefined
  return formatQualityLabel(preferred, labelForPreferred)
}
