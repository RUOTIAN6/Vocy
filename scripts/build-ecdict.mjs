/**
 * ECDICT 核心离线词库自动裁剪与首字母分片脚本
 *
 * 来源：https://github.com/skywind3000/ECDICT (MIT License)
 * 裁剪规则（覆盖 99% 日常阅读、视频精听与考试词汇）：
 *   1. tag 非空（中考/高考/四六级/考研/雅思/托福/GRE）
 *   2. 牛津核心词（oxford = 1）
 *   3. 柯林斯星级词（collins > 0）
 *   4. 词频靠前（frq > 0 && frq <= 50000 或 bnc > 0 && bnc <= 50000）
 * 输出格式：public/dict/{a..z}.json，每条记录为紧凑数组 [phonetic, translation, exchange, tag]
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
const OUT_DIR = path.join(ROOT_DIR, 'public', 'dict')
const ECDICT_CSV_URL =
  process.env.ECDICT_CSV_URL ||
  'https://raw.githubusercontent.com/skywind3000/ECDICT/master/ecdict.csv'

const MAX_FREQ_RANK = 50000

/**
 * 严格 RFC-4180 CSV 解析器（逐字符扫描，支持字段内换行与双引号转义）
 */
function parseCsvRows(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch === '\r') {
      // 跳过 CR，由 LF 统一换行
    } else {
      field += ch
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

function shouldKeepWord(cols, idx) {
  const word = (cols[idx.word] || '').trim()
  if (!word || !/^[a-zA-Z]/.test(word)) return false
  // 跳过带空格的超长短语，保持核心单词词库轻量
  if (word.includes(' ') || word.length > 36) return false

  const translation = (cols[idx.translation] || '').trim()
  const exchange = (cols[idx.exchange] || '').trim()
  if (!translation && !exchange) return false

  const tag = (cols[idx.tag] || '').trim()
  const oxford = (cols[idx.oxford] || '').trim()
  const collins = Number(cols[idx.collins] || 0)
  const bnc = Number(cols[idx.bnc] || 0)
  const frq = Number(cols[idx.frq] || 0)

  const hasExamTag = tag.length > 0
  const isOxford = oxford === '1'
  const isCollins = Number.isFinite(collins) && collins > 0
  const isHighFreq =
    (Number.isFinite(frq) && frq > 0 && frq <= MAX_FREQ_RANK) ||
    (Number.isFinite(bnc) && bnc > 0 && bnc <= MAX_FREQ_RANK)

  return hasExamTag || isOxford || isCollins || isHighFreq
}

function normalizeTag(rawTag, oxford) {
  const tokens = rawTag ? rawTag.split(/\s+/).filter(Boolean) : []
  if (oxford === '1' && !tokens.includes('oxford')) {
    tokens.push('oxford')
  }
  return tokens.join(' ')
}

function cleanTranslation(raw) {
  // 保留前 4 条非空中文释义行，既保证多词性完整又大幅压缩体积
  const lines = raw
    .replace(/\\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const chineseLines = lines.filter((line) => /[\u4e00-\u9fa5]/.test(line))
  const chosen = (chineseLines.length > 0 ? chineseLines : lines).slice(0, 4)
  return chosen.join('\n')
}

async function main() {
  console.log(`[build-ecdict] 正在下载 ECDICT 源词库：${ECDICT_CSV_URL}`)
  const resp = await fetch(ECDICT_CSV_URL, {
    headers: { 'User-Agent': 'YouTubeLearn-DictBuilder' },
  })
  if (!resp.ok) {
    throw new Error(`下载 ecdict.csv 失败：HTTP ${resp.status}`)
  }

  const csvText = await resp.text()
  console.log(`[build-ecdict] 下载完成（${(csvText.length / 1048576).toFixed(2)} MB），正在解析并裁剪…`)

  const rows = parseCsvRows(csvText)
  if (rows.length < 2) {
    throw new Error('CSV 内容异常，未解析到有效词条')
  }

  const header = rows[0].map((h) => h.trim().toLowerCase())
  const idx = {
    word: header.indexOf('word'),
    phonetic: header.indexOf('phonetic'),
    translation: header.indexOf('translation'),
    oxford: header.indexOf('oxford'),
    collins: header.indexOf('collins'),
    tag: header.indexOf('tag'),
    bnc: header.indexOf('bnc'),
    frq: header.indexOf('frq'),
    exchange: header.indexOf('exchange'),
  }

  const shards = Object.create(null)
  for (let code = 97; code <= 122; code += 1) {
    shards[String.fromCharCode(code)] = Object.create(null)
  }

  let keptCount = 0
  for (let i = 1; i < rows.length; i += 1) {
    const cols = rows[i]
    if (cols.length < 5) continue
    if (!shouldKeepWord(cols, idx)) continue

    const key = (cols[idx.word] || '').trim().toLowerCase()
    const bucket = key[0]
    if (!shards[bucket]) continue

    const phonetic = (cols[idx.phonetic] || '').trim()
    const translation = cleanTranslation(cols[idx.translation] || '')
    const exchange = (cols[idx.exchange] || '').trim()
    const tag = normalizeTag((cols[idx.tag] || '').trim(), (cols[idx.oxford] || '').trim())

    if (!translation && !exchange) continue

    // 保留更完整释义的同名小写词条（优先覆盖无释义条目）
    const existing = shards[bucket][key]
    if (Array.isArray(existing) && existing[1].length >= translation.length) {
      continue
    }

    if (!existing) keptCount += 1
    shards[bucket][key] = [phonetic, translation, exchange, tag]
  }

  fs.mkdirSync(OUT_DIR, { recursive: true })

  let rawTotalBytes = 0
  let gzipTotalBytes = 0
  for (let code = 97; code <= 122; code += 1) {
    const letter = String.fromCharCode(code)
    const content = JSON.stringify(shards[letter])
    const outPath = path.join(OUT_DIR, `${letter}.json`)
    fs.writeFileSync(outPath, content, 'utf8')
    const rawSize = Buffer.byteLength(content, 'utf8')
    const gzSize = zlib.gzipSync(content, { level: 9 }).byteLength
    rawTotalBytes += rawSize
    gzipTotalBytes += gzSize
  }

  const meta = {
    source: 'ECDICT (MIT)',
    generatedAt: new Date().toISOString(),
    wordCount: keptCount,
    rawBytes: rawTotalBytes,
    gzipBytes: gzipTotalBytes,
  }
  fs.writeFileSync(path.join(OUT_DIR, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')

  console.log(
    `[build-ecdict] 完成！保留核心词条 ${keptCount.toLocaleString()} 个，原始分片 ${(rawTotalBytes / 1048576).toFixed(2)} MB，Gzip 压缩后 ${(gzipTotalBytes / 1048576).toFixed(2)} MB`,
  )
}

main().catch((err) => {
  console.error('[build-ecdict] 失败：', err)
  process.exit(1)
})
