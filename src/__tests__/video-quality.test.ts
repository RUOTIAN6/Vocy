import { describe, expect, it } from 'vitest'
import {
  formatCurrentQualitySummary,
  formatQualityLabel,
  isValidQualityCode,
  normalizeQualityOptions,
} from '@/services/video-quality'

describe('video-quality', () => {
  it('正确校验 YouTube 画质代码白名单', () => {
    expect(isValidQualityCode('auto')).toBe(true)
    expect(isValidQualityCode('hd2160')).toBe(true)
    expect(isValidQualityCode('HD1080')).toBe(true)
    expect(isValidQualityCode('medium')).toBe(true)
    expect(isValidQualityCode('4k_invalid')).toBe(false)
    expect(isValidQualityCode("hd1080');alert(1)//")).toBe(false)
  })

  it('将画质代码格式化为可读标签并保留帧率标签', () => {
    expect(formatQualityLabel('auto')).toBe('自动')
    expect(formatQualityLabel('unknown')).toBe('自动')
    expect(formatQualityLabel('hd2160')).toBe('2160p 4K')
    expect(formatQualityLabel('hd1080')).toBe('1080p')
    expect(formatQualityLabel('hd1080', '1080p60')).toBe('1080p60')
    expect(formatQualityLabel('large')).toBe('480p')
    expect(formatQualityLabel('medium')).toBe('360p')
  })

  it('对可用画质去重、过滤非法项、按高到低排序并置顶自动', () => {
    const result = normalizeQualityOptions([
      { quality: 'medium', label: '360p' },
      { quality: 'hd1080', label: 'hd1080' },
      { quality: 'hd1080', label: '1080p60' },
      { quality: 'auto', label: 'Auto' },
      { quality: 'bogus', label: '9999p' },
      { quality: 'hd2160', label: '2160p 4K' },
      { quality: 'hd720', label: '720p' },
    ])

    expect(result).toEqual([
      { value: 'auto', label: '自动' },
      { value: 'hd2160', label: '2160p 4K' },
      { value: 'hd1080', label: '1080p60' },
      { value: 'hd720', label: '720p' },
      { value: 'medium', label: '360p' },
    ])

    expect(normalizeQualityOptions(['small', 'hd720', 'small', 'unknown'])).toEqual([
      { value: 'auto', label: '自动' },
      { value: 'hd720', label: '720p' },
      { value: 'small', label: '240p' },
    ])
  })

  it('正确格式化菜单行右侧的画质摘要文本', () => {
    expect(formatCurrentQualitySummary('auto', '')).toBe('自动')
    expect(formatCurrentQualitySummary('auto', 'unknown')).toBe('自动')
    expect(formatCurrentQualitySummary('auto', 'hd720')).toBe('自动 (720p)')
    expect(formatCurrentQualitySummary('auto', 'hd1080', '1080p60')).toBe('自动 (1080p60)')
    expect(formatCurrentQualitySummary('hd1080', 'hd1080', '1080p60')).toBe('1080p60')
    expect(formatCurrentQualitySummary('hd2160', 'hd720', '720p')).toBe('2160p 4K')
  })
})
