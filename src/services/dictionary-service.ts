import type { ApiConfig } from '@/types/subtitle'
import { buildChatCompletionsUrl } from './url-validator'
import { requestLlmJson } from './llm-http'
import { normalizeLookupWord } from './word-tokenizer'

export type VoiceAccent = 'us' | 'uk'

export interface WordDefinitionEntry {
  pos: string
  meaning: string
}

export interface DualPhonetics {
  ukPhonetic?: string
  usPhonetic?: string
  ukAudioUrl?: string
  usAudioUrl?: string
}

export interface WordLookupResult extends DualPhonetics {
  word: string
  phonetic: string
  audioUrl?: string
  definitions: WordDefinitionEntry[]
  lemmaNote?: string
  tags?: string[]
  source: 'ecdict' | 'local' | 'online' | 'fallback'
}

export interface AiWordExplanation {
  contextMeaning: string
  usageNote: string
  collocations: string[]
}

export interface AiWordLookupOptions {
  apiConfig: ApiConfig
  targetLanguage: string
  word: string
  sentence: string
  signal?: AbortSignal
}

// 紧凑分片格式：[phonetic, translation, exchange, tag]
type EcdictTuple = [string, string, string, string]
type EcdictShard = Record<string, EcdictTuple>

const LONGTAIL_CACHE_KEY = 'ytlearn_longtail_dict_v1'
const MAX_LONGTAIL_CACHE_ENTRIES = 300
const DUAL_PHONETICS_CACHE_KEY = 'ytlearn_dual_phonetics_v1'
const MAX_DUAL_PHONETICS_CACHE_ENTRIES = 500

const shardMemoryCache = new Map<string, EcdictShard | null>()
const shardLoadingPromises = new Map<string, Promise<EcdictShard | null>>()
const dualPhoneticsMemoryCache = new Map<string, DualPhonetics | null>()
const dualPhoneticsPendingPromises = new Map<string, Promise<DualPhonetics | null>>()
const aiCache = new Map<string, AiWordExplanation>()
let currentAudio: HTMLAudioElement | null = null

// 精简内置词典（作为分片尚未加载时的零延迟首帧响应兜底）
const FALLBACK_LOCAL_DICT: Record<
  string,
  {
    phonetic: string
    ukPhonetic: string
    usPhonetic: string
    definitions: WordDefinitionEntry[]
    lemmaNote?: string
  }
> = {
  comes: {
    phonetic: '/kʌmz/',
    ukPhonetic: '/kʌmz/',
    usPhonetic: '/kʌmz/',
    definitions: [
      { pos: 'v', meaning: '来，来到，发生，成为' },
      { pos: 'prep', meaning: '（提及的时间）到来' },
    ],
    lemmaNote: 'come（动词第三人称单数）',
  },
  rolling: {
    phonetic: '/ˈroʊlɪŋ/',
    ukPhonetic: '/ˈrəʊlɪŋ/',
    usPhonetic: '/ˈroʊlɪŋ/',
    definitions: [
      { pos: 'v', meaning: '滚动；（摄影机）正在录制' },
      { pos: 'adj', meaning: '持续的，连绵起伏的' },
    ],
    lemmaNote: 'roll（动词现在分词）',
  },
  markets: {
    phonetic: '/ˈmɑːrkɪts/',
    ukPhonetic: '/ˈmɑːkɪts/',
    usPhonetic: '/ˈmɑːrkɪts/',
    definitions: [
      { pos: 'n', meaning: '市场，集市，行情（复数）' },
      { pos: 'v', meaning: '推销，销售（第三人称单数）' },
    ],
    lemmaNote: 'market（名词复数 / 动词三单）',
  },
  scams: {
    phonetic: '/skæmz/',
    ukPhonetic: '/skæmz/',
    usPhonetic: '/skæmz/',
    definitions: [
      { pos: 'n', meaning: '骗局，诈骗行为（复数）' },
      { pos: 'v', meaning: '诈骗，行骗（第三人称单数）' },
    ],
    lemmaNote: 'scam（名词复数 / 动词三单）',
  },
}

const EXCHANGE_FORM_LABEL: Record<string, string> = {
  p: '过去式',
  d: '过去分词',
  i: '现在分词',
  '3': '第三人称单数',
  r: '比较级',
  t: '最高级',
  s: '复数',
}

const TAG_LABEL_MAP: Record<string, string> = {
  zk: '中考',
  gk: '高考',
  cet4: '四级',
  cet6: '六级',
  ky: '考研',
  toefl: '托福',
  ielts: '雅思',
  gre: 'GRE',
  oxford: '牛津',
}

const POS_ABBR_MAP: Record<string, string> = {
  verb: 'v',
  noun: 'n',
  adjective: 'adj',
  adverb: 'adv',
  preposition: 'prep',
  pronoun: 'pron',
  conjunction: 'conj',
  interjection: 'int',
  exclamation: 'int',
}

/**
 * 解析 ECDICT 多行中文释义（如 `v. 来，来到\nn. 精液`）为结构化词性胶囊列表
 */
export function parseEcdictTranslation(raw: string): WordDefinitionEntry[] {
  if (!raw.trim()) return []
  const lines = raw
    .replace(/\\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  const entries: WordDefinitionEntry[] = []
  for (const line of lines) {
    const posMatch = line.match(/^([a-z]{1,6})\.\s*(.+)$/i)
    if (posMatch) {
      entries.push({
        pos: posMatch[1].toLowerCase(),
        meaning: posMatch[2].trim(),
      })
    } else if (/^\[.+\]/.test(line)) {
      const bracketMatch = line.match(/^\[([^\]]+)\]\s*(.+)$/)
      if (bracketMatch) {
        entries.push({
          pos: bracketMatch[1].slice(0, 4).toLowerCase(),
          meaning: bracketMatch[2].trim(),
        })
      } else {
        entries.push({ pos: '释', meaning: line })
      }
    } else {
      entries.push({ pos: '释', meaning: line })
    }
    if (entries.length >= 4) break
  }
  return entries
}

/**
 * 解析 ECDICT exchange 词形变化字段（如 `0:come/1:3` -> `come（第三人称单数）`）
 */
export function parseEcdictExchange(exchange: string): {
  lemma?: string
  note?: string
} {
  if (!exchange.trim()) return {}
  const map: Record<string, string> = {}
  exchange.split('/').forEach((part) => {
    const sep = part.indexOf(':')
    if (sep > 0) {
      map[part.slice(0, sep)] = part.slice(sep + 1).trim()
    }
  })

  if (map['0'] && map['1']) {
    const formCodes = map['1'].split('').filter(Boolean)
    const labels = formCodes
      .map((code) => EXCHANGE_FORM_LABEL[code])
      .filter((label): label is string => Boolean(label))
    return {
      lemma: map['0'].toLowerCase(),
      note: labels.length > 0 ? `${map['0']}（${labels.join(' / ')}）` : `原形：${map['0']}`,
    }
  }

  const parts: string[] = []
  if (map['p']) parts.push(`过去式 ${map['p']}`)
  if (map['d']) parts.push(`过去分词 ${map['d']}`)
  if (map['i']) parts.push(`现在分词 ${map['i']}`)
  if (map['s']) parts.push(`复数 ${map['s']}`)
  if (parts.length > 0) {
    return { note: parts.slice(0, 3).join(' · ') }
  }
  return {}
}

/**
 * 将 ECDICT 英文考试标签映射为简洁中文徽标
 */
export function parseEcdictTags(rawTag: string): string[] {
  if (!rawTag.trim()) return []
  const labels: string[] = []
  for (const token of rawTag.toLowerCase().split(/\s+/)) {
    const mapped = TAG_LABEL_MAP[token]
    if (mapped && !labels.includes(mapped)) {
      labels.push(mapped)
    }
    if (labels.length >= 4) break
  }
  return labels
}

/**
 * 拼接有道词典真人发音 MP3 地址
 * - 英音：type=1
 * - 美音：type=2
 */
export function getYoudaoVoiceUrl(word: string, accent: VoiceAccent = 'us'): string {
  const cleanWord = normalizeLookupWord(word) || word.trim()
  const type = accent === 'uk' ? 1 : 2
  return `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(cleanWord)}&type=${type}`
}

/**
 * 规范化音标字符串：将 ECDICT 旧式符号转换为标准 IPA 并统一包裹 `/.../`
 */
export function normalizeIpa(raw: string): string {
  const trimmed = raw.trim().replace(/^[/[]+|[/\]]+$/g, '').trim()
  if (!trimmed) return ''

  const normalized = trimmed
    // NOTE: ECDICT 中常用西里尔字母 ә (\u04d9) 替代标准拉丁央元音 ə (\u0259)
    .replace(/\u04d9/g, '\u0259')
    // ASCII 冒号、单引号及字母前点号分别对应 IPA 长音、主重音和次重音符
    .replace(/:/g, '\u02d0')
    .replace(/'/g, '\u02c8')
    .replace(/\.(?=[a-zɑɒɔəɛɜɪʊʌʃʒθðŋ])/gi, '\u02cc')

  return `/${normalized}/`
}

export interface FreeDictApiEntry {
  phonetic?: string
  phonetics?: Array<{ text?: string; audio?: string }>
  meanings?: Array<{
    partOfSpeech?: string
    definitions?: Array<{ definition?: string }>
  }>
}

/**
 * 从 Free Dictionary API 词条中提取英/美双音标与对应音频链接
 */
export function extractDualPhoneticsFromApi(entry: FreeDictApiEntry): DualPhonetics {
  let ukPhonetic: string | undefined
  let usPhonetic: string | undefined
  let ukAudioUrl: string | undefined
  let usAudioUrl: string | undefined

  const uniqueTexts: string[] = []
  const pushUniqueText = (text: string): void => {
    if (text && !uniqueTexts.includes(text)) {
      uniqueTexts.push(text)
    }
  }

  for (const item of entry.phonetics ?? []) {
    const audio = item.audio?.trim() || ''
    const text = item.text ? normalizeIpa(item.text) : ''
    if (text) pushUniqueText(text)

    const isUkAudio = /-uk(\.|-)/i.test(audio) || /\/uk\//i.test(audio)
    const isUsAudio = /-us(\.|-)/i.test(audio) || /\/us\//i.test(audio)

    if (isUkAudio) {
      if (audio && !ukAudioUrl) ukAudioUrl = audio
      if (text && !ukPhonetic) ukPhonetic = text
    } else if (isUsAudio) {
      if (audio && !usAudioUrl) usAudioUrl = audio
      if (text && !usPhonetic) usPhonetic = text
    }
  }

  if (entry.phonetic) {
    pushUniqueText(normalizeIpa(entry.phonetic))
  }

  // 若音频标签未能覆盖双音标，则按常见英/美音标特征自动区分卷舌与非卷舌变体
  if ((!ukPhonetic || !usPhonetic) && uniqueTexts.length > 0) {
    // NOTE: 词首辅音 ɹ（如 director 中的 ˈɹɛ）英美共用，不能单独作为美式判据；
    // 需优先识别括号可选卷舌 (ɹ)、英式元音 ɒ/əʊ 以及美式卷舌元音 ɚ/ɝ/oʊ
    const ukStrongPattern = /\(ɹ\)|ɒ|əʊ/
    const usStrongPattern = /[ɚɝ]|oʊ/
    const usPostVocalicRPattern = /[ɑɔəɛɪʊʌ]ɹ(?![a-zɑɒɔəɛɜɪʊʌ])/i

    if (!ukPhonetic) {
      ukPhonetic = uniqueTexts.find((text) => text !== usPhonetic && ukStrongPattern.test(text))
    }
    if (!usPhonetic) {
      usPhonetic =
        uniqueTexts.find(
          (text) => text !== ukPhonetic && !ukStrongPattern.test(text) && usStrongPattern.test(text),
        ) ??
        uniqueTexts.find(
          (text) =>
            text !== ukPhonetic && !ukStrongPattern.test(text) && usPostVocalicRPattern.test(text),
        )
    }

    // 仍缺单边时，用另一条可用音标兜底，确保英美同音词（如 comes）也同时展示音标
    if (!ukPhonetic && !usPhonetic) {
      ukPhonetic = uniqueTexts[0]
      usPhonetic = uniqueTexts.length > 1 ? uniqueTexts[1] : uniqueTexts[0]
    } else if (!ukPhonetic) {
      ukPhonetic = uniqueTexts.find((text) => text !== usPhonetic) ?? usPhonetic
    } else if (!usPhonetic) {
      usPhonetic = uniqueTexts.find((text) => text !== ukPhonetic) ?? ukPhonetic
    }
  }

  return { ukPhonetic, usPhonetic, ukAudioUrl, usAudioUrl }
}

function readDualPhoneticsCache(): Record<string, DualPhonetics> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(DUAL_PHONETICS_CACHE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, DualPhonetics>) : {}
  } catch {
    return {}
  }
}

function saveDualPhoneticsCacheEntry(word: string, dual: DualPhonetics): void {
  if (typeof localStorage === 'undefined') return
  try {
    const cache = readDualPhoneticsCache()
    cache[word] = dual
    const keys = Object.keys(cache)
    if (keys.length > MAX_DUAL_PHONETICS_CACHE_ENTRIES) {
      keys.slice(0, keys.length - MAX_DUAL_PHONETICS_CACHE_ENTRIES).forEach((key) => {
        delete cache[key]
      })
    }
    localStorage.setItem(DUAL_PHONETICS_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // 忽略配额限制
  }
}

function getCachedDualPhonetics(normalized: string): DualPhonetics | null {
  if (dualPhoneticsMemoryCache.has(normalized)) {
    return dualPhoneticsMemoryCache.get(normalized) ?? null
  }
  const cache = readDualPhoneticsCache()
  if (Object.prototype.hasOwnProperty.call(cache, normalized)) {
    const hit = cache[normalized]
    dualPhoneticsMemoryCache.set(normalized, hit)
    return hit
  }
  return null
}

/**
 * 静默拉取并缓存单词的英/美双音标（离线或失败时返回 null，不中断主流程）
 */
export async function fetchDualPhonetics(
  rawWord: string,
  signal?: AbortSignal,
): Promise<DualPhonetics | null> {
  const normalized = normalizeLookupWord(rawWord)
  if (!normalized || typeof window === 'undefined') return null

  const cached = getCachedDualPhonetics(normalized)
  if (cached) return cached
  if (dualPhoneticsMemoryCache.has(normalized)) return null

  const pending = dualPhoneticsPendingPromises.get(normalized)
  if (pending) return pending

  const promise = fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(normalized)}`,
    { signal },
  )
    .then(async (resp) => {
      if (!resp.ok) {
        dualPhoneticsMemoryCache.set(normalized, null)
        return null
      }
      const json = (await resp.json()) as FreeDictApiEntry[]
      const entry = json?.[0]
      if (!entry) {
        dualPhoneticsMemoryCache.set(normalized, null)
        return null
      }
      const dual = extractDualPhoneticsFromApi(entry)
      if (!dual.ukPhonetic && !dual.usPhonetic) {
        dualPhoneticsMemoryCache.set(normalized, null)
        return null
      }
      dualPhoneticsMemoryCache.set(normalized, dual)
      saveDualPhoneticsCacheEntry(normalized, dual)
      return dual
    })
    .catch(() => null)
    .finally(() => {
      dualPhoneticsPendingPromises.delete(normalized)
    })

  dualPhoneticsPendingPromises.set(normalized, promise)
  return promise
}

function readLongtailCache(): Record<string, WordLookupResult> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(LONGTAIL_CACHE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, WordLookupResult>) : {}
  } catch {
    return {}
  }
}

function saveLongtailCacheEntry(word: string, entry: WordLookupResult): void {
  if (typeof localStorage === 'undefined') return
  try {
    const cache = readLongtailCache()
    cache[word] = entry
    const keys = Object.keys(cache)
    if (keys.length > MAX_LONGTAIL_CACHE_ENTRIES) {
      keys.slice(0, keys.length - MAX_LONGTAIL_CACHE_ENTRIES).forEach((k) => {
        delete cache[k]
      })
    }
    localStorage.setItem(LONGTAIL_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // 忽略配额限制
  }
}

async function loadEcdictShard(letter: string): Promise<EcdictShard | null> {
  if (!/^[a-z]$/.test(letter) || typeof window === 'undefined') return null
  if (shardMemoryCache.has(letter)) {
    return shardMemoryCache.get(letter) ?? null
  }
  const pending = shardLoadingPromises.get(letter)
  if (pending) return pending

  const promise = fetch(`/dict/${letter}.json`)
    .then(async (resp) => {
      if (!resp.ok) {
        shardMemoryCache.set(letter, null)
        return null
      }
      const data = (await resp.json()) as EcdictShard
      shardMemoryCache.set(letter, data)
      return data
    })
    .catch(() => {
      shardMemoryCache.set(letter, null)
      return null
    })
    .finally(() => {
      shardLoadingPromises.delete(letter)
    })

  shardLoadingPromises.set(letter, promise)
  return promise
}

async function lookupInEcdict(normalized: string): Promise<WordLookupResult | null> {
  const firstLetter = normalized[0]
  if (!firstLetter || !/^[a-z]$/.test(firstLetter)) return null

  const shard = await loadEcdictShard(firstLetter)
  if (!shard) return null

  const tuple = Object.prototype.hasOwnProperty.call(shard, normalized)
    ? shard[normalized]
    : undefined
  if (!Array.isArray(tuple)) return null

  const [rawPhonetic, rawTranslation, rawExchange, rawTag] = tuple
  const exchangeInfo = parseEcdictExchange(rawExchange)
  let definitions = parseEcdictTranslation(rawTranslation)
  let phonetic = rawPhonetic ? normalizeIpa(rawPhonetic) : ''
  let tags = parseEcdictTags(rawTag)

  // 若变形词本身只有原形指针而缺少中文释义，自动联动原形词条补齐
  if (exchangeInfo.lemma && (definitions.length === 0 || !phonetic)) {
    const lemmaShard = await loadEcdictShard(exchangeInfo.lemma[0])
    const lemmaTuple = lemmaShard?.[exchangeInfo.lemma]
    if (lemmaTuple) {
      if (definitions.length === 0) {
        definitions = parseEcdictTranslation(lemmaTuple[1])
      }
      if (!phonetic && lemmaTuple[0]) {
        phonetic = normalizeIpa(lemmaTuple[0])
      }
      if (tags.length === 0) {
        tags = parseEcdictTags(lemmaTuple[3])
      }
    }
  }

  if (definitions.length === 0) return null

  const cachedDual = getCachedDualPhonetics(normalized)

  return {
    word: normalized,
    phonetic: cachedDual?.usPhonetic || cachedDual?.ukPhonetic || phonetic,
    ukPhonetic: cachedDual?.ukPhonetic || phonetic || undefined,
    usPhonetic: cachedDual?.usPhonetic || phonetic || undefined,
    ukAudioUrl: cachedDual?.ukAudioUrl,
    usAudioUrl: cachedDual?.usAudioUrl,
    audioUrl: cachedDual?.usAudioUrl ?? cachedDual?.ukAudioUrl,
    definitions,
    lemmaNote: exchangeInfo.note,
    tags,
    source: 'ecdict',
  }
}

/**
 * 同步快速兜底查询（仅用于浮卡打开首帧即时显示，避免白闪）
 */
export function lookupWordLocal(rawWord: string): WordLookupResult | null {
  const normalized = normalizeLookupWord(rawWord)
  if (!normalized) return null

  // 若该首字母分片已加载在内存，直接同步返回 ECDICT 结果（真正零延迟）
  const cachedShard = shardMemoryCache.get(normalized[0])
  const tuple =
    cachedShard && Object.prototype.hasOwnProperty.call(cachedShard, normalized)
      ? cachedShard[normalized]
      : undefined
  if (Array.isArray(tuple)) {
    const definitions = parseEcdictTranslation(tuple[1])
    if (definitions.length > 0) {
      const exchangeInfo = parseEcdictExchange(tuple[2])
      const phonetic = tuple[0] ? normalizeIpa(tuple[0]) : ''
      const cachedDual = getCachedDualPhonetics(normalized)
      return {
        word: normalized,
        phonetic: cachedDual?.usPhonetic || cachedDual?.ukPhonetic || phonetic,
        ukPhonetic: cachedDual?.ukPhonetic || phonetic || undefined,
        usPhonetic: cachedDual?.usPhonetic || phonetic || undefined,
        ukAudioUrl: cachedDual?.ukAudioUrl,
        usAudioUrl: cachedDual?.usAudioUrl,
        audioUrl: cachedDual?.usAudioUrl ?? cachedDual?.ukAudioUrl,
        definitions,
        lemmaNote: exchangeInfo.note,
        tags: parseEcdictTags(tuple[3]),
        source: 'ecdict',
      }
    }
  }

  const direct = FALLBACK_LOCAL_DICT[normalized]
  if (!direct) return null
  return {
    word: normalized,
    phonetic: direct.phonetic,
    ukPhonetic: direct.ukPhonetic,
    usPhonetic: direct.usPhonetic,
    definitions: direct.definitions,
    lemmaNote: direct.lemmaNote,
    source: 'local',
  }
}

/**
 * 三层离线优先查词：
 * 1. 裁剪版 ECDICT 核心离线分片词库（5~6 万词，零延迟离线）
 * 2. 长尾词持久化缓存（localStorage）
 * 3. Free Dictionary API 在线兜底并自动回写缓存
 */
export async function lookupWordWithFallback(
  rawWord: string,
  signal?: AbortSignal,
): Promise<WordLookupResult> {
  const normalized = normalizeLookupWord(rawWord)
  if (!normalized) {
    return {
      word: rawWord,
      phonetic: '',
      definitions: [{ pos: 'web', meaning: '未识别到有效英文单词' }],
      source: 'fallback',
    }
  }

  // 1) 优先查 ECDICT 离线核心分片
  const ecdictHit = await lookupInEcdict(normalized)
  if (ecdictHit) return ecdictHit

  // 2) 检查本地长尾词缓存
  const longtailCache = readLongtailCache()
  if (longtailCache[normalized]) {
    return longtailCache[normalized]
  }

  // 3) 精简内置词兜底（避免离线状态下常见词查不到）
  const localHit = lookupWordLocal(normalized)
  if (localHit) return localHit

  // 4) 长尾生僻词走在线词典并缓存到本地
  try {
    const resp = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(normalized)}`,
      { signal },
    )
    if (resp.ok) {
      const json = (await resp.json()) as FreeDictApiEntry[]
      const entry = json?.[0]
      if (entry) {
        const dual = extractDualPhoneticsFromApi(entry)
        const fallbackAudioObj =
          entry.phonetics?.find((p) => p.audio && p.audio.includes('-us')) ??
          entry.phonetics?.find((p) => p.audio)
        const definitions: WordDefinitionEntry[] = []

        entry.meanings?.forEach((meaning) => {
          const rawPos = (meaning.partOfSpeech ?? '').toLowerCase()
          const pos = POS_ABBR_MAP[rawPos] ?? (rawPos || 'web')
          const firstDef = meaning.definitions?.[0]?.definition
          if (firstDef && definitions.length < 4) {
            definitions.push({ pos, meaning: firstDef })
          }
        })

        if (definitions.length > 0) {
          if (dual.ukPhonetic || dual.usPhonetic) {
            dualPhoneticsMemoryCache.set(normalized, dual)
            saveDualPhoneticsCacheEntry(normalized, dual)
          }
          const result: WordLookupResult = {
            word: normalized,
            phonetic: dual.usPhonetic || dual.ukPhonetic || (entry.phonetic ? normalizeIpa(entry.phonetic) : ''),
            ukPhonetic: dual.ukPhonetic,
            usPhonetic: dual.usPhonetic,
            ukAudioUrl: dual.ukAudioUrl,
            usAudioUrl: dual.usAudioUrl,
            audioUrl: dual.usAudioUrl ?? dual.ukAudioUrl ?? (fallbackAudioObj?.audio || undefined),
            definitions,
            source: 'online',
          }
          saveLongtailCacheEntry(normalized, result)
          return result
        }
      }
    }
  } catch {
    // 离线或被中断时回退提示使用 AI 释义
  }

  return {
    word: normalized,
    phonetic: '',
    definitions: [
      { pos: 'web', meaning: '暂未命中离线词库，点击下方「AI 释义」获取语境精讲' },
    ],
    source: 'fallback',
  }
}

/**
 * 容错解析大模型返回的单词语境精讲 JSON
 */
export function parseAiWordExplanation(rawContent: string): AiWordExplanation | null {
  if (!rawContent.trim()) return null
  const fenced = rawContent.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = (fenced ? fenced[1] : rawContent).trim()
  const jsonMatch = candidate.match(/\{[\s\S]*\}/)
  if (!jsonMatch) return null

  try {
    const parsed = JSON.parse(jsonMatch[0]) as Partial<AiWordExplanation>
    if (typeof parsed.contextMeaning !== 'string' || !parsed.contextMeaning.trim()) {
      return null
    }
    return {
      contextMeaning: parsed.contextMeaning.trim(),
      usageNote: typeof parsed.usageNote === 'string' ? parsed.usageNote.trim() : '',
      collocations: Array.isArray(parsed.collocations)
        ? parsed.collocations
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 3)
        : [],
    }
  } catch {
    return null
  }
}

/**
 * 调用用户自定义大模型 API 生成当前句子语境下的精准释义与用法提示
 */
export async function lookupWordWithAi(
  options: AiWordLookupOptions,
): Promise<AiWordExplanation> {
  const { apiConfig, targetLanguage, word, sentence, signal } = options
  const normalized = normalizeLookupWord(word)
  const cacheKey = `${normalized}::${sentence.trim()}::${targetLanguage}`
  const cached = aiCache.get(cacheKey)
  if (cached) return cached

  if (!apiConfig.apiKey.trim()) {
    throw new Error('请先在「设置」中填入大模型 API Key')
  }

  const endpoint = buildChatCompletionsUrl(apiConfig.baseUrl)
  const systemPrompt = [
    `你是一名精准简洁的英语词汇精讲助手，请结合例句语境，用${targetLanguage}解释目标单词。`,
    '严格只返回如下 JSON 对象，不要添加任何多余文字：',
    '{"contextMeaning":"在该句中的最准确中文释义","usageNote":"简短语法/词形/语气提示（不超过40字）","collocations":["常见搭配1","常见搭配2"]}',
  ].join('\n')

  const response = await requestLlmJson({
    url: endpoint,
    method: 'POST',
    apiKey: apiConfig.apiKey.trim(),
    signal,
    body: {
      model: apiConfig.model.trim() || 'gpt-4o-mini',
      temperature: 0.2,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `单词：${word}\n例句：${sentence}` },
      ],
    },
  })

  if (!response.ok) {
    throw new Error(`AI 释义请求失败（HTTP ${response.status}）`)
  }

  const json = (response.data ?? {}) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const content = json.choices?.[0]?.message?.content ?? ''
  const parsed = parseAiWordExplanation(content)
  if (!parsed) {
    throw new Error('AI 返回格式无法解析，请重试')
  }

  aiCache.set(cacheKey, parsed)
  return parsed
}

/**
 * 播放单词真人发音：
 * 1. 优先播放有道词典真人 MP3（英音 type=1 / 美音 type=2）
 * 2. 失败时尝试在线词典音频链接
 * 3. 离线兜底使用系统 SpeechSynthesis 语音合成
 */
export function speakWord(
  word: string,
  accent: VoiceAccent = 'us',
  fallbackAudioUrl?: string,
): void {
  const cleanWord = normalizeLookupWord(word) || word
  const youdaoUrl = getYoudaoVoiceUrl(cleanWord, accent)

  if (currentAudio) {
    currentAudio.pause()
    currentAudio = null
  }

  const tryPlayUrl = (url: string, onFail: () => void): void => {
    try {
      const audio = new Audio(url)
      currentAudio = audio
      void audio.play().catch(onFail)
    } catch {
      onFail()
    }
  }

  tryPlayUrl(youdaoUrl, () => {
    if (fallbackAudioUrl) {
      tryPlayUrl(fallbackAudioUrl, () => fallbackSpeechSynthesis(cleanWord, accent))
    } else {
      fallbackSpeechSynthesis(cleanWord, accent)
    }
  })
}

function fallbackSpeechSynthesis(word: string, accent: VoiceAccent): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(word)
    utterance.lang = accent === 'uk' ? 'en-GB' : 'en-US'
    utterance.rate = 0.92
    window.speechSynthesis.speak(utterance)
  } catch {
    // 静默忽略不支持语音合成的环境
  }
}
