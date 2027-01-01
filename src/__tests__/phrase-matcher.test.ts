import { describe, expect, it } from 'vitest'
import { segmentSubtitleWithPhrases } from '@/services/phrase-matcher'

describe('phrase-matcher', () => {
  it('能识别常见短语、俚语与词形变化并保留完整原文', () => {
    const input =
      "Particularly when it comes to romance scams, I've been covering black markets for dozens of victims."
    const segments = segmentSubtitleWithPhrases(input)
    const reconstructed = segments.map((s) => s.text).join('')
    expect(reconstructed).toBe(input)

    const phrases = segments
      .filter((s): s is Extract<typeof s, { kind: 'phrase' }> => s.kind === 'phrase')
      .map((s) => s.entry.id)

    expect(phrases).toContain('when_it_comes_to')
    expect(phrases).toContain('romance_scam')
    expect(phrases).toContain('black_market')
    expect(phrases).toContain('dozens_of')
  })

  it('支持不规则动词与复数变体匹配', () => {
    const segments = segmentSubtitleWithPhrases(
      'We flipped the script and got it right away.',
    )
    const phrases = segments
      .filter((s): s is Extract<typeof s, { kind: 'phrase' }> => s.kind === 'phrase')
      .map((s) => s.entry.id)

    expect(phrases).toContain('flip_the_script')
    expect(phrases).toContain('get_it')
    expect(phrases).toContain('right_away')
  })

  it('最长短语优先匹配且无重叠', () => {
    const input = 'We decided to do it for the first time, at the end of the day.'
    const segments = segmentSubtitleWithPhrases(input)
    expect(segments.map((s) => s.text).join('')).toBe(input)

    const phrases = segments
      .filter((s): s is Extract<typeof s, { kind: 'phrase' }> => s.kind === 'phrase')
      .map((s) => s.text)

    expect(phrases).toContain('for the first time')
    expect(phrases).toContain('at the end of the day')
  })

  it('无短语普通句子原样返回 plain 片段', () => {
    const input = 'Hello everyone today.'
    expect(segmentSubtitleWithPhrases(input)).toEqual([
      { kind: 'plain', text: input },
    ])
  })
})
