import { describe, expect, it } from 'vitest'
import {
  normalizeLookupWord,
  tokenizeEnglishText,
} from '@/services/word-tokenizer'
import {
  extractDualPhoneticsFromApi,
  getYoudaoVoiceUrl,
  lookupWordLocal,
  normalizeIpa,
  parseAiWordExplanation,
  parseEcdictExchange,
  parseEcdictTags,
  parseEcdictTranslation,
} from '@/services/dictionary-service'

describe('word-tokenizer', () => {
  it('将英文句子拆分为单词与原样标点空白，保留缩写', () => {
    const tokens = tokenizeEnglishText("We're covering black markets, right?")
    const words = tokens.filter((t) => t.isWord).map((t) => t.normalized)
    expect(words).toEqual(["we're", 'covering', 'black', 'markets', 'right'])
    expect(tokens.map((t) => t.text).join('')).toBe("We're covering black markets, right?")
  })

  it('去除首尾标点并小写规范化单词', () => {
    expect(normalizeLookupWord('  "Scams!"  ')).toBe('scams')
    expect(normalizeLookupWord('(comes,)')).toBe('comes')
  })
})

describe('dictionary-service', () => {
  it('内置兜底词典能零延迟命中高频词', () => {
    const comes = lookupWordLocal('comes')
    expect(comes).not.toBeNull()
    expect(comes?.phonetic).toBe('/kʌmz/')
    expect(comes?.definitions.length).toBeGreaterThan(0)
  })

  it('正确解析 ECDICT 多行词性释义', () => {
    const defs = parseEcdictTranslation('v. 来，来到，发生\nn. [网络] 来吧\nprep. 到达')
    expect(defs).toEqual([
      { pos: 'v', meaning: '来，来到，发生' },
      { pos: 'n', meaning: '[网络] 来吧' },
      { pos: 'prep', meaning: '到达' },
    ])
  })

  it('正确解析 ECDICT 词形变化 exchange 字段', () => {
    expect(parseEcdictExchange('0:come/1:3')).toEqual({
      lemma: 'come',
      note: 'come（第三人称单数）',
    })
    expect(parseEcdictExchange('p:came/d:come/i:coming/s:comes')).toEqual({
      note: '过去式 came · 过去分词 come · 现在分词 coming',
    })
  })

  it('正确映射 ECDICT 考试与核心词标签', () => {
    expect(parseEcdictTags('zk gk cet4 ielts oxford')).toEqual(['中考', '高考', '四级', '雅思'])
    expect(parseEcdictTags('ky toefl oxford')).toEqual(['考研', '托福', '牛津'])
  })

  it('正确拼接有道英音(type=1)与美音(type=2)真人发音地址', () => {
    expect(getYoudaoVoiceUrl('comes', 'uk')).toBe(
      'https://dict.youdao.com/dictvoice?audio=comes&type=1',
    )
    expect(getYoudaoVoiceUrl('Comes!', 'us')).toBe(
      'https://dict.youdao.com/dictvoice?audio=comes&type=2',
    )
  })

  it('正确规范化 ECDICT 旧式音标符号为标准 IPA', () => {
    expect(normalizeIpa("di'rektә")).toBe('/diˈrektə/')
    expect(normalizeIpa("'mɑ:kit")).toBe('/ˈmɑːkit/')
    expect(normalizeIpa(".intә'næʃәnәl")).toBe('/ˌintəˈnæʃənəl/')
    expect(normalizeIpa('  /kʌmz/  ')).toBe('/kʌmz/')
    expect(normalizeIpa('   ')).toBe('')
  })

  it('从在线词典结果中准确提取英/美双音标', () => {
    expect(
      extractDualPhoneticsFromApi({
        phonetics: [
          { text: '/ˈwɔːtə/', audio: 'https://example.com/water-uk.mp3' },
          { text: '/ˈwɔtəɹ/', audio: 'https://example.com/water-us.mp3' },
        ],
      }),
    ).toEqual({
      ukPhonetic: '/ˈwɔːtə/',
      usPhonetic: '/ˈwɔtəɹ/',
      ukAudioUrl: 'https://example.com/water-uk.mp3',
      usAudioUrl: 'https://example.com/water-us.mp3',
    })

    expect(
      extractDualPhoneticsFromApi({
        phonetics: [{ text: '/daɪˈɹɛktə(ɹ)/' }, { text: '/daɪˈɹɛktɚ/' }],
      }),
    ).toEqual({
      ukPhonetic: '/daɪˈɹɛktə(ɹ)/',
      usPhonetic: '/daɪˈɹɛktɚ/',
      ukAudioUrl: undefined,
      usAudioUrl: undefined,
    })

    expect(
      extractDualPhoneticsFromApi({
        phonetic: '/kʌmz/',
        phonetics: [{ text: '/kʌmz/', audio: 'https://example.com/comes-1-us.mp3' }],
      }),
    ).toEqual({
      ukPhonetic: '/kʌmz/',
      usPhonetic: '/kʌmz/',
      ukAudioUrl: undefined,
      usAudioUrl: 'https://example.com/comes-1-us.mp3',
    })
  })

  it('内置兜底词典为英美发音差异词提供不同双音标', () => {
    const markets = lookupWordLocal('markets')
    expect(markets?.ukPhonetic).toBe('/ˈmɑːkɪts/')
    expect(markets?.usPhonetic).toBe('/ˈmɑːrkɪts/')

    const rolling = lookupWordLocal('rolling')
    expect(rolling?.ukPhonetic).toBe('/ˈrəʊlɪŋ/')
    expect(rolling?.usPhonetic).toBe('/ˈroʊlɪŋ/')
  })

  it('容错解析 Markdown 代码块包裹的 AI 语境释义 JSON', () => {
    const raw = [
      '```json',
      '{"contextMeaning":"涉及、提到","usageNote":"when it comes to 为固定搭配","collocations":["when it comes to"]}',
      '```',
    ].join('\n')

    expect(parseAiWordExplanation(raw)).toEqual({
      contextMeaning: '涉及、提到',
      usageNote: 'when it comes to 为固定搭配',
      collocations: ['when it comes to'],
    })
  })
})
